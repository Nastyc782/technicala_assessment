import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  return NextResponse.json(db.prepare("SELECT * FROM categories WHERE is_active=1 ORDER BY name").all());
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
  const name = cleanText(body.name, 100);
  if (!name) return NextResponse.json({ error: "Category name is required." }, { status: 400 });
  try {
    const result = db.prepare("INSERT INTO categories(name) VALUES (?)").run(name);
    return NextResponse.json(db.prepare("SELECT * FROM categories WHERE id=?").get(result.lastInsertRowid), { status: 201 });
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "Category already exists." }, { status: 409 });
    }
    throw error;
  }
}
