import { NextRequest, NextResponse } from "next/server";
import { authorizationError, currentUser, hashPassword, issueSession, setSessionCookies, verifyPassword } from "@/lib/auth";
import db from "@/lib/db";

export async function PATCH(request: NextRequest) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const user = currentUser(request);
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const currentPassword = body.currentPassword;
  const newPassword = body.newPassword;
  if (typeof currentPassword !== "string" || typeof newPassword !== "string" ||
      newPassword.length < 12 || newPassword.length > 200) {
    return NextResponse.json({ error: "Enter the current password and a new password of at least 12 characters." }, { status: 400 });
  }
  const stored = db.prepare("SELECT password_hash FROM users WHERE id=? AND is_active=1")
    .get(user.id) as { password_hash: string } | undefined;
  if (!stored || !verifyPassword(currentPassword, stored.password_hash)) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
  }
  const update = db.transaction(() => {
    db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(hashPassword(newPassword), user.id);
    db.prepare("DELETE FROM sessions WHERE user_id=?").run(user.id);
  });
  update();
  const session = issueSession(user.id);
  const response = NextResponse.json({ success: true, csrfToken: session.csrfToken });
  setSessionCookies(response, session.token, session.csrfToken);
  return response;
}
