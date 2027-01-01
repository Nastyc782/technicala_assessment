import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { isValidDate, positiveInteger } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const date = request.nextUrl.searchParams.get("date");
  const query = date
    ? `SELECT a.*, s.name, s.student_number FROM attendance a JOIN students s ON s.id=a.student_id WHERE a.attendance_date=? ORDER BY s.name`
    : `SELECT a.*, s.name, s.student_number FROM attendance a JOIN students s ON s.id=a.student_id ORDER BY a.attendance_date DESC, s.name`;
  return NextResponse.json(date ? db.prepare(query).all(date) : db.prepare(query).all());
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
  const studentId = positiveInteger(body.studentId);
  if (!studentId || !isValidDate(body.date) || !["Present", "Absent", "Late"].includes(String(body.status))) {
    return NextResponse.json({ error: "Student, date and a valid status are required." }, { status: 400 });
  }
  if (!db.prepare("SELECT 1 FROM students WHERE id=?").get(studentId)) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }
  try {
    const result = db.prepare("INSERT INTO attendance (student_id,attendance_date,status) VALUES (?,?,?)")
      .run(studentId, body.date, body.status);
    return NextResponse.json(db.prepare("SELECT * FROM attendance WHERE id=?").get(result.lastInsertRowid), { status: 201 });
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "Attendance is already recorded for this student on this date." }, { status: 409 });
    }
    throw error;
  }
}
