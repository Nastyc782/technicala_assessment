import { NextRequest, NextResponse } from "next/server";
import { authorizationError, currentUser } from "@/lib/auth";
import db from "@/lib/db";
import { positiveInteger } from "@/lib/validation";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true, true);
  if (denied) return denied;
  const { id } = await params;
  const userId = positiveInteger(id);
  if (!userId) return NextResponse.json({ error: "Invalid user id." }, { status: 400 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "isActive must be a boolean." }, { status: 400 });
  }
  const user = db.prepare("SELECT role FROM users WHERE id=?").get(userId) as { role: string } | undefined;
  if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });
  if (!body.isActive && user.role === "admin") {
    const activeAdmins = (db.prepare("SELECT COUNT(*) AS count FROM users WHERE role='admin' AND is_active=1").get() as { count: number }).count;
    if (activeAdmins <= 1) return NextResponse.json({ error: "The last active administrator cannot be disabled." }, { status: 409 });
  }
  const update = db.transaction(() => {
    db.prepare("UPDATE users SET is_active=? WHERE id=?").run(body.isActive ? 1 : 0, userId);
    if (!body.isActive) db.prepare("DELETE FROM sessions WHERE user_id=?").run(userId);
  });
  update();
  const current = currentUser(request);
  if (current?.id === userId && !body.isActive) {
    return NextResponse.json({ success: true, sessionEnded: true });
  }
  return NextResponse.json({ success: true });
}
