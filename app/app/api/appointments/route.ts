import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText, isValidDate, isValidEmail, isValidTime } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const status = request.nextUrl.searchParams.get("status");
  if (status && !["Pending", "Confirmed", "Cancelled"].includes(status)) {
    return NextResponse.json({ error: "Invalid appointment status." }, { status: 400 });
  }
  const rows = status
    ? db.prepare("SELECT * FROM appointments WHERE status = ? ORDER BY appointment_date, appointment_time").all(status)
    : db.prepare("SELECT * FROM appointments ORDER BY appointment_date, appointment_time").all();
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
  const customerName = cleanText(body.customerName, 120);
  const email = isValidEmail(body.email) ? body.email.trim() : null;
  const phone = body.phone === undefined || body.phone === "" ? "" : cleanText(body.phone, 40);
  const date = isValidDate(body.date) ? body.date : null;
  const time = isValidTime(body.time) ? body.time : null;
  const status = body.status === undefined ? "Pending" : body.status;
  if (!customerName || !email || phone === null || !date || !time ||
      date < new Date().toISOString().slice(0, 10) ||
      !["Pending", "Confirmed", "Cancelled"].includes(String(status))) {
    return NextResponse.json({ error: "Customer name, email, date and time are required." }, { status: 400 });
  }
  try {
    const result = db.prepare(
      "INSERT INTO appointments (customer_name,email,phone,appointment_date,appointment_time,status) VALUES (?,?,?,?,?,?)"
    ).run(customerName, email, phone, date, time, status);
    return NextResponse.json(db.prepare("SELECT * FROM appointments WHERE id = ?").get(result.lastInsertRowid), { status: 201 });
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "This time slot is already booked." }, { status: 409 });
    }
    throw error;
  }
}
