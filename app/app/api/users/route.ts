import { NextRequest, NextResponse } from "next/server";
import { authorizationError, hashPassword } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText, isValidEmail } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request, false, true);
  if (denied) return denied;
  return NextResponse.json(db.prepare(`SELECT id, name, email, role, is_active, created_at
    FROM users ORDER BY name`).all());
}

export async function POST(request: NextRequest) {
  const denied = authorizationError(request, true, true);
  if (denied) return denied;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const name = cleanText(body.name, 120);
  const email = isValidEmail(body.email) ? body.email.trim().toLowerCase() : null;
  const password = body.password;
  const role = body.role === undefined || body.role === "staff"
    ? "staff"
    : body.role === "admin" ? "admin" : null;
  if (!name || !email || typeof password !== "string" || password.length < 12 ||
      password.length > 200 || !role) {
    return NextResponse.json({ error: "Name, valid email, role and a password of at least 12 characters are required." }, { status: 400 });
  }
  try {
    const result = db.prepare(`INSERT INTO users (name,email,password_hash,role)
      VALUES (?,?,?,?)`).run(name, email, hashPassword(password), role);
    return NextResponse.json(db.prepare(`SELECT id,name,email,role,is_active,created_at
      FROM users WHERE id=?`).get(result.lastInsertRowid), { status: 201 });
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "A user with that email already exists." }, { status: 409 });
    }
    throw error;
  }
}
