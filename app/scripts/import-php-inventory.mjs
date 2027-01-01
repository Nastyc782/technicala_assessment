import Database from "better-sqlite3";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const source = JSON.parse(Buffer.concat(chunks).toString("utf8"));
const db = new Database(fileURLToPath(new URL("../assessment.db", import.meta.url)));
db.pragma("foreign_keys = ON");
const imageDirectory = fileURLToPath(new URL("../storage/product-images/", import.meta.url));

function importImage(product) {
  if (typeof product.image_data_base64 !== "string" || typeof product.image_path !== "string") return null;
  const originalName = path.basename(product.image_path);
  if (originalName !== product.image_path || !/^[A-Za-z0-9._-]{1,120}$/.test(originalName)) return null;
  const extension = path.extname(originalName).toLowerCase();
  if (![".jpg", ".jpeg", ".png", ".webp"].includes(extension)) return null;
  const bytes = Buffer.from(product.image_data_base64, "base64");
  if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) return null;
  const valid = extension === ".png"
    ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : extension === ".webp"
      ? bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
      : bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!valid) return null;
  const filename = `legacy-${Number(product.id)}-${originalName}`;
  mkdirSync(imageDirectory, { recursive: true });
  writeFileSync(path.join(imageDirectory, filename), bytes);
  return filename;
}

const requireRows = name => {
  if (!Array.isArray(source[name])) throw new Error(`Missing ${name} rows in the source export.`);
  return source[name];
};
const categoryNames = new Map(requireRows("categories").map(category => [Number(category.id), String(category.name).trim()]));
const importedProductIds = new Map();
const importedSaleIds = new Map();
const importedUserIds = new Map();

const importData = db.transaction(() => {
  for (const category of requireRows("categories")) {
    const name = String(category.name ?? "").trim();
    if (!name) throw new Error(`Source category ${category.id} has no name.`);
    db.prepare("INSERT OR IGNORE INTO categories(name,description,is_active) VALUES (?,?,?)")
      .run(name, category.description ?? null, Number(category.is_active) ? 1 : 0);
  }

  for (const user of requireRows("users")) {
    const existing = db.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE").get(user.email);
    const role = user.role === "admin" ? "admin" : "staff";
    if (existing) {
      db.prepare(`UPDATE users SET name=?,password_hash=?,role=?,is_active=? WHERE id=?`)
        .run(user.name, user.password_hash, role, Number(user.is_active) ? 1 : 0, existing.id);
      importedUserIds.set(Number(user.id), Number(existing.id));
    } else {
      const result = db.prepare(`INSERT INTO users (name,email,password_hash,role,is_active)
        VALUES (?,?,?,?,?)`)
        .run(user.name, user.email, user.password_hash, role, Number(user.is_active) ? 1 : 0);
      importedUserIds.set(Number(user.id), Number(result.lastInsertRowid));
    }
  }

  for (const product of requireRows("products")) {
    const categoryName = categoryNames.get(Number(product.category_id));
    if (!categoryName) throw new Error(`Source product ${product.id} points to missing category ${product.category_id}.`);
    const categoryId = db.prepare("SELECT id FROM categories WHERE name=? COLLATE NOCASE").get(categoryName)?.id;
    if (!categoryId) throw new Error(`Could not map source category ${product.category_id}.`);
    const imagePath = importImage(product);
    const values = [
      product.name, categoryName, Number(categoryId), Number(product.selling_price), Number(product.purchase_price),
      Number(product.quantity), Number(product.min_stock), product.sku,
      product.description ?? null, imagePath, Number(product.is_active) ? 1 : 0,
    ];
    const existing = db.prepare("SELECT id FROM products WHERE sku=?").get(product.sku);
    if (existing) {
      db.prepare(`UPDATE products SET name=?,category=?,category_id=?,price=?,purchase_price=?,quantity=?,
        low_stock_threshold=?,description=?,image_path=?,is_active=? WHERE id=?`)
        .run(values[0], values[1], values[2], values[3], values[4], values[5], values[6], values[8], values[9], values[10], existing.id);
      importedProductIds.set(Number(product.id), Number(existing.id));
    } else {
      const result = db.prepare(`INSERT INTO products
        (name,category,category_id,price,purchase_price,quantity,low_stock_threshold,sku,description,image_path,is_active)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(...values);
      importedProductIds.set(Number(product.id), Number(result.lastInsertRowid));
    }
  }

  for (const sale of requireRows("sales")) {
    const soldBy = sale.sold_by === null ? null : importedUserIds.get(Number(sale.sold_by));
    if (sale.sold_by !== null && !soldBy) throw new Error(`Sale ${sale.id} references missing user ${sale.sold_by}.`);
    const existing = db.prepare("SELECT id FROM sales WHERE sale_number=?").get(sale.sale_number);
    if (existing) {
      importedSaleIds.set(Number(sale.id), Number(existing.id));
    } else {
      const result = db.prepare("INSERT INTO sales (sale_number,sold_by,total_amount,created_at) VALUES (?,?,?,?)")
        .run(sale.sale_number, soldBy ?? null, Number(sale.total_amount), sale.created_at);
      importedSaleIds.set(Number(sale.id), Number(result.lastInsertRowid));
    }
  }

  for (const item of requireRows("sale_items")) {
    const saleId = importedSaleIds.get(Number(item.sale_id));
    const productId = importedProductIds.get(Number(item.product_id));
    if (!saleId || !productId) throw new Error(`Sale item ${item.id} has a missing sale or product.`);
    const exists = db.prepare("SELECT 1 FROM sale_items WHERE sale_id=?").get(saleId);
    if (exists) continue;
    db.prepare(`INSERT INTO sale_items
      (sale_id,product_id,product_name,quantity,unit_price,subtotal) VALUES (?,?,?,?,?,?)`)
      .run(saleId, productId, item.product_name, Number(item.quantity), Number(item.unit_price), Number(item.subtotal));
  }

  const movementInsert = db.prepare(`INSERT OR IGNORE INTO stock_movements
    (product_id,sale_id,user_id,movement_type,quantity_change,quantity_before,quantity_after,notes,legacy_movement_id,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  for (const movement of requireRows("stock_movements")) {
    const productId = importedProductIds.get(Number(movement.product_id));
    const saleId = movement.sale_id === null ? null : importedSaleIds.get(Number(movement.sale_id));
    const userId = movement.user_id === null ? null : importedUserIds.get(Number(movement.user_id));
    if (!productId || (movement.sale_id !== null && !saleId) || (movement.user_id !== null && !userId)) {
      throw new Error(`Stock movement ${movement.id} has a missing product or sale.`);
    }
    movementInsert.run(
      productId, saleId ?? null, userId ?? null, movement.movement_type, Number(movement.quantity_change),
      Number(movement.quantity_before), Number(movement.quantity_after),
      movement.notes ?? null, Number(movement.id), movement.created_at
    );
  }
});

try {
  importData();
  console.log(JSON.stringify({
    importedUsers: requireRows("users").length,
    importedCategories: requireRows("categories").length,
    importedProducts: importedProductIds.size,
    importedSales: importedSaleIds.size,
    importedSaleItems: requireRows("sale_items").length,
    importedStockMovements: requireRows("stock_movements").length,
  }));
} finally {
  db.close();
}
