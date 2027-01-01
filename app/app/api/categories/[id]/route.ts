import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { cleanText, positiveInteger } from "@/lib/validation";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true, true);
  if (denied) return denied;
  const { id } = await params;
  const categoryId = positiveInteger(id);
  if (!categoryId) return NextResponse.json({ error: "Invalid category id." }, { status: 400 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const name = cleanText(body.name, 100);
  if (!name) return NextResponse.json({ error: "Category name is required." }, { status: 400 });
  const current = db.prepare("SELECT name FROM categories WHERE id=?").get(categoryId) as { name: string } | undefined;
  if (!current) return NextResponse.json({ error: "Category not found." }, { status: 404 });
  try {
    const update = db.transaction(() => {
      db.prepare("UPDATE categories SET name=? WHERE id=?").run(name, categoryId);
      db.prepare("UPDATE products SET category=? WHERE category=? COLLATE NOCASE").run(name, current.name);
    });
    update();
  } catch (error: unknown) {
    if (String(error).includes("UNIQUE")) {
      return NextResponse.json({ error: "Category already exists." }, { status: 409 });
    }
    throw error;
  }
  return NextResponse.json(db.prepare("SELECT * FROM categories WHERE id=?").get(categoryId));
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(_request, true, true);
  if (denied) return denied;
  const { id } = await params;
  const categoryId = positiveInteger(id);
  if (!categoryId) return NextResponse.json({ error: "Invalid category id." }, { status: 400 });
  const category = db.prepare("SELECT name FROM categories WHERE id=?").get(categoryId) as { name: string } | undefined;
  if (!category) return NextResponse.json({ error: "Category not found." }, { status: 404 });
  if (db.prepare("SELECT 1 FROM products WHERE category_id=? AND is_active=1").get(categoryId)) {
    return NextResponse.json({ error: "Move or archive products in this category before deleting it." }, { status: 409 });
  }
  db.prepare("DELETE FROM categories WHERE id=?").run(categoryId);
  return NextResponse.json({ success: true });
}
