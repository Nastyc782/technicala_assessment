import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText, isValidDate, nonNegativeMoney } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const category = request.nextUrl.searchParams.get("category");
  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  if ((from && !isValidDate(from)) || (to && !isValidDate(to)) || (from && to && from > to)) {
    return NextResponse.json({ error: "Use valid dates and ensure the start date is not after the end date." }, { status: 400 });
  }
  let sql = "SELECT * FROM transactions WHERE 1=1";
  const params: string[] = [];
  if (category) { sql += " AND category=?"; params.push(category); }
  if (from) { sql += " AND transaction_date>=?"; params.push(from); }
  if (to) { sql += " AND transaction_date<=?"; params.push(to); }
  sql += " ORDER BY transaction_date DESC, id DESC";
  return NextResponse.json(db.prepare(sql).all(...params));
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
  const description = cleanText(body.description, 200);
  const amount = nonNegativeMoney(body.amount);
  const category = cleanText(body.category, 100);
  if (!description || amount === null || amount <= 0 || !category ||
      !isValidDate(body.date) || !["Income", "Expense"].includes(String(body.type))) {
    return NextResponse.json({ error: "All transaction fields are required." }, { status: 400 });
  }
  const result = db.prepare(
    "INSERT INTO transactions (description,amount,type,category,transaction_date) VALUES (?,?,?,?,?)"
  ).run(description, amount, body.type, category, body.date);
  return NextResponse.json(db.prepare("SELECT * FROM transactions WHERE id=?").get(result.lastInsertRowid), { status: 201 });
}
