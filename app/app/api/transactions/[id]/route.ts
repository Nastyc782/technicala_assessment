import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText, isValidDate, nonNegativeMoney, positiveInteger } from "@/lib/validation";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const transactionId = positiveInteger(id);
  if (!transactionId) return NextResponse.json({ error: "Invalid transaction id." }, { status: 400 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const transaction = db.prepare("SELECT * FROM transactions WHERE id=?").get(transactionId) as
    { description: string; amount: number; type: string; category: string; transaction_date: string } | undefined;
  if (!transaction) return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  const description = body.description === undefined ? transaction.description : cleanText(body.description, 200);
  const amount = body.amount === undefined ? transaction.amount : nonNegativeMoney(body.amount);
  const type = body.type === undefined ? transaction.type : body.type;
  const category = body.category === undefined ? transaction.category : cleanText(body.category, 100);
  const date = body.date === undefined ? transaction.transaction_date : body.date;
  if (!description || amount === null || amount <= 0 || !category ||
      !["Income", "Expense"].includes(String(type)) || !isValidDate(date)) {
    return NextResponse.json({ error: "Transaction details are invalid." }, { status: 400 });
  }
  db.prepare(`UPDATE transactions SET description=?,amount=?,type=?,category=?,transaction_date=?
    WHERE id=?`).run(description, amount, type, category, date, transactionId);
  return NextResponse.json(db.prepare("SELECT * FROM transactions WHERE id=?").get(transactionId));
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const transactionId = positiveInteger(id);
  if (!transactionId) return NextResponse.json({ error: "Invalid transaction id." }, { status: 400 });
  const result = db.prepare("DELETE FROM transactions WHERE id=?").run(transactionId);
  if (!result.changes) return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  return NextResponse.json({ success: true });
}
