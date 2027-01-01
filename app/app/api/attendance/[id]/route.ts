import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { isValidDate, positiveInteger } from "@/lib/validation";

type AttendanceRecord = { student_id: number; attendance_date: string; status: string };

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const attendanceId = positiveInteger(id);
  if (!attendanceId) return NextResponse.json({ error: "Invalid attendance id." }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const record = db.prepare("SELECT student_id, attendance_date, status FROM attendance WHERE id=?")
    .get(attendanceId) as AttendanceRecord | undefined;
  if (!record) return NextResponse.json({ error: "Attendance record not found." }, { status: 404 });

  const studentId = body.studentId === undefined ? record.student_id : positiveInteger(body.studentId);
  const date = body.date === undefined ? record.attendance_date : body.date;
  const status = body.status === undefined ? record.status : body.status;
  if (!studentId || !isValidDate(date) || !["Present", "Absent", "Late"].includes(String(status))) {
    return NextResponse.json({ error: "Student, date and a valid status are required." }, { status: 400 });
  }
  if (!db.prepare("SELECT 1 FROM students WHERE id=?").get(studentId)) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }
  try {
    db.prepare("UPDATE attendance SET student_id=?, attendance_date=?, status=? WHERE id=?")
      .run(studentId, date, status, attendanceId);
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "Attendance is already recorded for this student on this date." }, { status: 409 });
    }
    throw error;
  }
  return NextResponse.json(db.prepare("SELECT * FROM attendance WHERE id=?").get(attendanceId));
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const attendanceId = positiveInteger(id);
  if (!attendanceId) return NextResponse.json({ error: "Invalid attendance id." }, { status: 400 });
  const result = db.prepare("DELETE FROM attendance WHERE id=?").run(attendanceId);
  if (!result.changes) return NextResponse.json({ error: "Attendance record not found." }, { status: 404 });
  return NextResponse.json({ success: true });
}
