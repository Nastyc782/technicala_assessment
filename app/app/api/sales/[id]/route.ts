import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { positiveInteger } from "@/lib/validation";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const { id } = await params;
  const saleId = positiveInteger(id);
  if (!saleId) return NextResponse.json({ error: "Invalid sale id." }, { status: 400 });
  const sale = db.prepare("SELECT id, sale_number, total_amount, created_at FROM sales WHERE id=?")
    .get(saleId) as { id: number; sale_number: string; total_amount: number; created_at: string } | undefined;
  if (!sale) return NextResponse.json({ error: "Sale not found." }, { status: 404 });
  const items = db.prepare(`SELECT product_id, product_name, quantity, unit_price, subtotal
    FROM sale_items WHERE sale_id=? ORDER BY id`).all(saleId);
  return NextResponse.json({ ...sale, items });
}
