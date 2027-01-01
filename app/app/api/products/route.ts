import { NextRequest, NextResponse } from "next/server";
import { authorizationError, currentUser } from "@/lib/auth";
import db from "@/lib/db";
import { randomUUID } from "node:crypto";
import { cleanText, nonNegativeInteger, nonNegativeMoney } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const search = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const category = request.nextUrl.searchParams.get("category")?.trim() ?? "";
  const sql = `SELECT * FROM products WHERE is_active=1
    AND (? = '' OR name LIKE ? OR sku LIKE ?)
    AND (? = '' OR category = ?)
    ORDER BY id DESC`;
  return NextResponse.json(db.prepare(sql).all(search, `%${search}%`, `%${search}%`, category, category));
}

export async function POST(request: NextRequest) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const name = cleanText(body.name, 160);
  const category = cleanText(body.category, 100);
  const sku = body.sku === undefined || body.sku === "" ? `AUTO-${randomUUID().slice(0, 12).toUpperCase()}` : cleanText(body.sku, 64);
  const price = nonNegativeMoney(body.sellingPrice ?? body.price);
  const purchasePrice = body.purchasePrice === undefined ? 0 : nonNegativeMoney(body.purchasePrice);
  const quantity = nonNegativeInteger(body.quantity);
  const threshold = body.threshold === undefined ? 5 : nonNegativeInteger(body.threshold);
  if (!name || !category || !sku || price === null || purchasePrice === null || quantity === null || threshold === null) {
    return NextResponse.json({ error: "Enter a valid product name, SKU, category, prices, quantity and stock threshold." }, { status: 400 });
  }
  try {
    const userId = currentUser(request)?.id ?? null;
    const createProduct = db.transaction(() => {
      db.prepare("INSERT OR IGNORE INTO categories(name) VALUES (?)").run(category);
      const categoryId = (db.prepare("SELECT id FROM categories WHERE name=? COLLATE NOCASE").get(category) as { id: number }).id;
      const result = db.prepare(`INSERT INTO products
        (name,category,category_id,price,purchase_price,quantity,low_stock_threshold,sku)
        VALUES (?,?,?,?,?,?,?,?)`)
        .run(name, category, categoryId, price, purchasePrice, quantity, threshold, sku);
      const productId = Number(result.lastInsertRowid);
      if (quantity > 0) {
        db.prepare(`INSERT INTO stock_movements
          (product_id,user_id,movement_type,quantity_change,quantity_before,quantity_after,notes)
          VALUES (?,?,'stock_in',?,?,?,'Opening stock')`)
          .run(productId, userId, quantity, 0, quantity);
      }
      return db.prepare("SELECT * FROM products WHERE id=?").get(productId);
    });
    return NextResponse.json(createProduct(), { status: 201 });
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "That SKU is already in use." }, { status: 409 });
    }
    throw error;
  }
}
