import { NextRequest, NextResponse } from "next/server";
import { authorizationError, currentUser } from "@/lib/auth";
import db from "@/lib/db";
import { InventoryError, recordSale } from "@/lib/inventory";
import { cleanText, nonNegativeInteger, nonNegativeMoney, positiveInteger } from "@/lib/validation";

type Product = {
  id: number;
  name: string;
  category: string;
  price: number;
  purchase_price: number;
  quantity: number;
  low_stock_threshold: number;
  sku: string;
  is_active: number;
};

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const productId = positiveInteger(id);
  if (!productId) return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (body.saleQuantity !== undefined) {
    try {
      recordSale([{ productId, quantity: body.saleQuantity }], currentUser(request)?.id);
      return NextResponse.json(db.prepare("SELECT * FROM products WHERE id=?").get(productId));
    } catch (error: unknown) {
      if (error instanceof InventoryError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      throw error;
    }
  }

  const current = db.prepare("SELECT * FROM products WHERE id=? AND is_active=1").get(productId) as Product | undefined;
  if (!current) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  const name = body.name === undefined ? current.name : cleanText(body.name, 160);
  const category = body.category === undefined ? current.category : cleanText(body.category, 100);
  const sku = body.sku === undefined ? current.sku : cleanText(body.sku, 64);
  const price = body.sellingPrice === undefined && body.price === undefined
    ? current.price
    : nonNegativeMoney(body.sellingPrice ?? body.price);
  const purchasePrice = body.purchasePrice === undefined ? current.purchase_price : nonNegativeMoney(body.purchasePrice);
  const quantity = body.quantity === undefined ? current.quantity : nonNegativeInteger(body.quantity);
  const threshold = body.threshold === undefined
    ? current.low_stock_threshold
    : nonNegativeInteger(body.threshold);
  if (!name || !category || !sku || price === null || purchasePrice === null || quantity === null || threshold === null) {
    return NextResponse.json({ error: "Product details are invalid." }, { status: 400 });
  }
  try {
    const updateProduct = db.transaction(() => {
      db.prepare("INSERT OR IGNORE INTO categories(name) VALUES (?)").run(category);
      const categoryId = (db.prepare("SELECT id FROM categories WHERE name=? COLLATE NOCASE").get(category) as { id: number }).id;
      if (quantity !== current.quantity) {
        const change = quantity - current.quantity;
        db.prepare(`INSERT INTO stock_movements
            (product_id,user_id,movement_type,quantity_change,quantity_before,quantity_after,notes)
            VALUES (?,?,'adjustment',?,?,?,'Manual product quantity adjustment')`)
            .run(productId, currentUser(request)?.id ?? null, change, current.quantity, quantity);
      }
      db.prepare(`UPDATE products SET name=?,category=?,category_id=?,sku=?,price=?,purchase_price=?,
        quantity=?,low_stock_threshold=? WHERE id=?`)
        .run(name, category, categoryId, sku, price, purchasePrice, quantity, threshold, productId);
      return db.prepare("SELECT * FROM products WHERE id=?").get(productId);
    });
    return NextResponse.json(updateProduct.immediate());
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "That SKU is already in use." }, { status: 409 });
    }
    throw error;
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const productId = positiveInteger(id);
  if (!productId) return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  const result = db.prepare("UPDATE products SET is_active=0 WHERE id=? AND is_active=1").run(productId);
  if (!result.changes) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  return NextResponse.json({ success: true });
}
