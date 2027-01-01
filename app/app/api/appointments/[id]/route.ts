import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText, isValidDate, isValidEmail, isValidTime, positiveInteger } from "@/lib/validation";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const appointmentId = positiveInteger(id);
  if (!appointmentId) return NextResponse.json({ error: "Invalid appointment id." }, { status: 400 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const appointment = db.prepare("SELECT * FROM appointments WHERE id = ?").get(appointmentId) as
    { customer_name: string; email: string; phone: string; appointment_date: string; appointment_time: string; status: string } | undefined;
  if (!appointment) return NextResponse.json({ error: "Appointment not found." }, { status: 404 });

  const customerName = body.customerName === undefined ? appointment.customer_name : cleanText(body.customerName, 120);
  const email = body.email === undefined ? appointment.email : isValidEmail(body.email) ? body.email.trim() : null;
  const phone = body.phone === undefined ? appointment.phone : body.phone === "" ? "" : cleanText(body.phone, 40);
  const date = body.date === undefined ? appointment.appointment_date : isValidDate(body.date) ? body.date : null;
  const time = body.time === undefined ? appointment.appointment_time : isValidTime(body.time) ? body.time : null;
  const status = body.status === undefined ? appointment.status : body.status;
  if (!customerName || !email || phone === null || !date || !time ||
      (status !== "Cancelled" && date < new Date().toISOString().slice(0, 10)) ||
      !["Pending", "Confirmed", "Cancelled"].includes(String(status))) {
    return NextResponse.json({ error: "Appointment details are invalid." }, { status: 400 });
  }
  try {
    db.prepare(`UPDATE appointments SET customer_name=?, email=?, phone=?, appointment_date=?,
      appointment_time=?, status=? WHERE id=?`)
      .run(customerName, email, phone, date, time, status, appointmentId);
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "This time slot is already booked." }, { status: 409 });
    }
    throw error;
  }
  return NextResponse.json(db.prepare("SELECT * FROM appointments WHERE id = ?").get(appointmentId));
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(_request, true);
  if (denied) return denied;
  const { id } = await params;
  const appointmentId = positiveInteger(id);
  if (!appointmentId) return NextResponse.json({ error: "Invalid appointment id." }, { status: 400 });
  const result = db.prepare("DELETE FROM appointments WHERE id = ?").run(appointmentId);
  if (!result.changes) return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  return NextResponse.json({ success: true });
}
