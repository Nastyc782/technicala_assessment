import { NextRequest, NextResponse } from "next/server";
import { authorizationError, currentUser } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText, positiveInteger } from "@/lib/validation";

const movementTypes = ["stock_in", "stock_out", "adjustment"] as const;
type MovementType = typeof movementTypes[number];

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const productId = request.nextUrl.searchParams.get("productId");
  const type = request.nextUrl.searchParams.get("type");
  const parsedProductId = productId === null ? null : positiveInteger(productId);
  if ((productId !== null && !parsedProductId) ||
      (type !== null && ![...movementTypes, "sale"].includes(type as MovementType | "sale"))) {
    return NextResponse.json({ error: "Invalid movement filter." }, { status: 400 });
  }
  const limit = Math.min(200, Math.max(1, Number(request.nextUrl.searchParams.get("limit")) || 100));
  const rows = db.prepare(`SELECT m.*, p.name AS product_name, p.sku
    FROM stock_movements m JOIN products p ON p.id=m.product_id
    WHERE (? IS NULL OR m.product_id=?)
      AND (? IS NULL OR m.movement_type=?)
    ORDER BY m.created_at DESC, m.id DESC LIMIT ?`)
    .all(parsedProductId, parsedProductId, type, type, limit);
  return NextResponse.json(rows);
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
  const productId = positiveInteger(body.productId);
  const type = body.movementType;
  const notes = body.notes === undefined || body.notes === "" ? "" : cleanText(body.notes, 500);
  if (!productId || !movementTypes.includes(type as MovementType) || notes === null) {
    return NextResponse.json({ error: "Product, movement type and valid notes are required." }, { status: 400 });
  }
  const quantityChange = type === "adjustment"
    ? Number(body.quantityChange)
    : (type === "stock_in" ? 1 : -1) * (positiveInteger(body.quantity) ?? 0);
  if (!Number.isSafeInteger(quantityChange) || quantityChange === 0) {
    return NextResponse.json({ error: "Enter a positive quantity or a non-zero whole-number adjustment." }, { status: 400 });
  }
  const product = db.prepare("SELECT quantity FROM products WHERE id=? AND is_active=1").get(productId) as
    { quantity: number } | undefined;
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  const recordMovement = db.transaction(() => {
    const before = db.prepare("SELECT quantity FROM products WHERE id=? AND is_active=1").get(productId) as
      { quantity: number } | undefined;
    if (!before) return { error: "Product not found.", status: 404 as const };
    const after = before.quantity + quantityChange;
    if (!Number.isSafeInteger(after) || after < 0) {
      return { error: "Stock cannot become negative.", status: 409 as const };
    }
    db.prepare("UPDATE products SET quantity=? WHERE id=?").run(after, productId);
    const movement = db.prepare(`INSERT INTO stock_movements
      (product_id,user_id,movement_type,quantity_change,quantity_before,quantity_after,notes)
      VALUES (?,?,?,?,?,?,?)`)
      .run(productId, currentUser(request)?.id ?? null, type, quantityChange, before.quantity, after, notes);
    return { movementId: Number(movement.lastInsertRowid), quantityBefore: before.quantity, quantityAfter: after };
  });
  const result = recordMovement.immediate();
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(db.prepare("SELECT * FROM stock_movements WHERE id=?").get(result.movementId), { status: 201 });
}
