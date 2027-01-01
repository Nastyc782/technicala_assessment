import { NextRequest, NextResponse } from "next/server";
import { issueSession, setSessionCookies, verifyPassword } from "@/lib/auth";
import db from "@/lib/db";
import { isValidEmail } from "@/lib/validation";

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isValidEmail(body.email) || typeof body.password !== "string" ||
      body.password.length < 1 || body.password.length > 200) {
    return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  }
  const user = db.prepare(`SELECT id, name, email, password_hash, role
    FROM users WHERE email=? COLLATE NOCASE AND is_active=1`)
    .get(body.email.trim()) as
    { id: number; name: string; email: string; password_hash: string; role: "admin" | "staff" } | undefined;
  if (!user || !verifyPassword(body.password, user.password_hash)) {
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }
  const session = issueSession(user.id);
  const response = NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    csrfToken: session.csrfToken,
  });
  response.headers.set("Cache-Control", "no-store");
  setSessionCookies(response, session.token, session.csrfToken);
  return response;
}
