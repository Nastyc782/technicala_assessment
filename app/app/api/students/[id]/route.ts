import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText, positiveInteger } from "@/lib/validation";

type Student = { name: string; student_number: string; class_name: string };

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const studentId = positiveInteger(id);
  if (!studentId) return NextResponse.json({ error: "Invalid student id." }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const student = db.prepare("SELECT name, student_number, class_name FROM students WHERE id=?")
    .get(studentId) as Student | undefined;
  if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });

  const name = body.name === undefined ? student.name : cleanText(body.name, 120);
  const studentNumber = body.studentNumber === undefined
    ? student.student_number
    : cleanText(body.studentNumber, 64);
  const className = body.className === undefined ? student.class_name : cleanText(body.className, 100);
  if (!name || !studentNumber || !className) {
    return NextResponse.json({ error: "Name, student number and class are required." }, { status: 400 });
  }
  try {
    db.prepare("UPDATE students SET name=?, student_number=?, class_name=? WHERE id=?")
      .run(name, studentNumber, className, studentId);
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "Student number already exists." }, { status: 409 });
    }
    throw error;
  }
  return NextResponse.json(db.prepare("SELECT * FROM students WHERE id=?").get(studentId));
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const studentId = positiveInteger(id);
  if (!studentId) return NextResponse.json({ error: "Invalid student id." }, { status: 400 });
  const result = db.prepare("DELETE FROM students WHERE id=?").run(studentId);
  if (!result.changes) return NextResponse.json({ error: "Student not found." }, { status: 404 });
  return NextResponse.json({ success: true });
}
