import { NextRequest, NextResponse } from "next/server";
import { authorizationError, currentUser } from "@/lib/auth";
import db from "@/lib/db";
import { InventoryError, recordSale } from "@/lib/inventory";
import { isValidDate } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  if ((from && !isValidDate(from)) || (to && !isValidDate(to))) {
    return NextResponse.json({ error: "Dates must use YYYY-MM-DD format." }, { status: 400 });
  }
  const sales = db.prepare(`SELECT id, sale_number, total_amount, created_at FROM sales
    WHERE (? IS NULL OR date(created_at) >= ?)
      AND (? IS NULL OR date(created_at) <= ?)
    ORDER BY created_at DESC, id DESC`)
    .all(from, from, to, to) as { id: number; sale_number: string; total_amount: number; created_at: string }[];
  return NextResponse.json(sales.map(sale => ({
    ...sale,
    items: db.prepare(`SELECT product_id, product_name, quantity, unit_price, subtotal
      FROM sale_items WHERE sale_id=? ORDER BY id`).all(sale.id),
  })));
}

export async function POST(request: NextRequest) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  let body: { items?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!Array.isArray(body.items)) {
    return NextResponse.json({ error: "A sale must include an items list." }, { status: 400 });
  }
  try {
    return NextResponse.json(recordSale(body.items, currentUser(request)?.id), { status: 201 });
  } catch (error: unknown) {
    if (error instanceof InventoryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
