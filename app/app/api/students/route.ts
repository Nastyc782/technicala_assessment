import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  return NextResponse.json(db.prepare(`
    SELECT s.*, 
      ROUND(100.0 * SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) / NULLIF(COUNT(a.id),0), 1) AS attendance_percentage,
      COUNT(a.id) AS recorded_days
    FROM students s
    LEFT JOIN attendance a ON a.student_id=s.id
    GROUP BY s.id ORDER BY s.name
  `).all());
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
  const name = cleanText(body.name, 120);
  const studentNumber = cleanText(body.studentNumber, 64);
  const className = cleanText(body.className, 100);
  if (!name || !studentNumber || !className) {
    return NextResponse.json({ error: "Name, student number and class are required." }, { status: 400 });
  }
  try {
    const result = db.prepare("INSERT INTO students (name,student_number,class_name) VALUES (?,?,?)")
      .run(name, studentNumber, className);
    return NextResponse.json(db.prepare("SELECT * FROM students WHERE id=?").get(result.lastInsertRowid), { status: 201 });
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "Student number already exists." }, { status: 409 });
    }
    throw error;
  }
}
