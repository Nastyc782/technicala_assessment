import { randomUUID } from "node:crypto";
import db from "@/lib/db";
import { positiveInteger } from "@/lib/validation";

export class InventoryError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "InventoryError";
  }
}

export type SaleInput = { productId: unknown; quantity: unknown };

export function recordSale(items: SaleInput[], userId?: number) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    throw new InventoryError("Select at least one product to sell.", 400);
  }
  const quantities = new Map<number, number>();
  for (const item of items) {
    const productId = positiveInteger(item.productId);
    const quantity = positiveInteger(item.quantity);
    if (!productId || !quantity) throw new InventoryError("Product ids and quantities must be positive integers.", 400);
    const total = (quantities.get(productId) ?? 0) + quantity;
    if (!Number.isSafeInteger(total)) throw new InventoryError("Sale quantity is too large.", 400);
    quantities.set(productId, total);
  }

  const transaction = db.transaction(() => {
    const saleNumber = `SALE-${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const resolved = [...quantities].map(([productId, quantity]) => {
      const product = db.prepare("SELECT id, name, price, quantity, is_active FROM products WHERE id=?")
        .get(productId) as { id: number; name: string; price: number; quantity: number; is_active: number } | undefined;
      if (!product || !product.is_active) throw new InventoryError(`Product ${productId} was not found.`, 404);
      if (quantity > product.quantity) throw new InventoryError(`Sale exceeds available stock for ${product.name}.`, 409);
      return { product, quantity, subtotal: Math.round(product.price * quantity * 100) / 100 };
    });
    const total = Math.round(resolved.reduce((sum, item) => sum + item.subtotal, 0) * 100) / 100;
    const saleResult = db.prepare("INSERT INTO sales (sale_number,total_amount,sold_by) VALUES (?,?,?)")
      .run(saleNumber, total, userId ?? null);
    const saleId = Number(saleResult.lastInsertRowid);
    const insertItem = db.prepare(`INSERT INTO sale_items
      (sale_id,product_id,product_name,quantity,unit_price,subtotal) VALUES (?,?,?,?,?,?)`);
    const updateStock = db.prepare("UPDATE products SET quantity=quantity-? WHERE id=? AND quantity>=?");
    const insertMovement = db.prepare(`INSERT INTO stock_movements
      (product_id,sale_id,user_id,movement_type,quantity_change,quantity_before,quantity_after,notes)
      VALUES (?,?,?,'sale',?,?,?,?)`);

    for (const item of resolved) {
      const result = updateStock.run(item.quantity, item.product.id, item.quantity);
      if (result.changes !== 1) throw new InventoryError("Stock changed before the sale could be completed.", 409);
      insertItem.run(saleId, item.product.id, item.product.name, item.quantity, item.product.price, item.subtotal);
      insertMovement.run(
        item.product.id,
        saleId,
        userId ?? null,
        -item.quantity,
        item.product.quantity,
        item.product.quantity - item.quantity,
        `Sale ${saleNumber}`
      );
    }

    return {
      id: saleId,
      saleNumber,
      totalAmount: total,
      items: resolved.map(item => ({
        productId: item.product.id,
        productName: item.product.name,
        quantity: item.quantity,
        unitPrice: item.product.price,
        subtotal: item.subtotal,
      })),
    };
  });
  return transaction.immediate();
}
