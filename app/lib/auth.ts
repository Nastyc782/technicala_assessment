import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";

const SESSION_COOKIE = "assessment_session";
const CSRF_COOKIE = "assessment_csrf";
const SESSION_LIFETIME_HOURS = 8;

export type AuthUser = { id: number; name: string; email: string; role: "admin" | "staff" };

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  if (/^\$2[aby]\$/.test(stored) || stored.startsWith("$2y$")) {
    const compatibleHash = stored.startsWith("$2y$") ? `$2b$${stored.slice(4)}` : stored;
    return bcrypt.compareSync(password, compatibleHash);
  }
  const [algorithm, salt, expected] = stored.split("$");
  if (algorithm !== "scrypt" || !salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, "hex");
  return expectedBuffer.length === actual.length && timingSafeEqual(actual, expectedBuffer);
}

const userCount = (db.prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number }).count;
if (userCount === 0) {
  const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
  if (!initialPassword || initialPassword.length < 12) {
    throw new Error("Set INITIAL_ADMIN_PASSWORD to at least 12 characters before initializing the first administrator.");
  }
  db.prepare("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')")
    .run("Demo Administrator", "demo@quantico.local", hashPassword(initialPassword));
}

export function currentUser(request: NextRequest): AuthUser | null {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = db.prepare(`SELECT u.id, u.name, u.email, u.role
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND julianday(s.expires_at) > julianday('now') AND u.is_active=1`)
    .get(hash(token)) as AuthUser | undefined;
  return session ?? null;
}

export function authorizationError(request: NextRequest, mutation = false, adminOnly = false) {
  const user = currentUser(request);
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (adminOnly && user.role !== "admin") {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }
  if (mutation) {
    const cookieToken = request.cookies.get(CSRF_COOKIE)?.value;
    const headerToken = request.headers.get("x-csrf-token");
    const origin = request.headers.get("origin");
    const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
    const session = sessionToken
      ? db.prepare("SELECT csrf_token FROM sessions WHERE token_hash=?")
        .get(hash(sessionToken)) as { csrf_token: string } | undefined
      : undefined;
    if (!cookieToken || cookieToken !== headerToken || cookieToken !== session?.csrf_token) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }
      if (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))) {
      return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
    }
  }
  return null;
}

export function setSessionCookies(response: NextResponse, sessionToken: string, csrfToken: string) {
  const secure = process.env.NODE_ENV === "production";
  const maxAge = SESSION_LIFETIME_HOURS * 60 * 60;
  response.cookies.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true, secure, sameSite: "lax", path: "/", maxAge,
  });
  response.cookies.set(CSRF_COOKIE, csrfToken, {
    httpOnly: false, secure, sameSite: "lax", path: "/", maxAge,
  });
}

export function issueSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const csrfToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_HOURS * 60 * 60 * 1000).toISOString();
  db.prepare("DELETE FROM sessions WHERE julianday(expires_at) <= julianday('now')").run();
  db.prepare("INSERT INTO sessions (user_id,token_hash,csrf_token,expires_at) VALUES (?,?,?,?)")
    .run(userId, hash(token), csrfToken, expiresAt);
  return { token, csrfToken };
}

export function revokeSession(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash=?").run(hash(token));
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  response.cookies.set(CSRF_COOKIE, "", { httpOnly: false, path: "/", maxAge: 0 });
}

export function csrfTokenFor(request: NextRequest) {
  return request.cookies.get(CSRF_COOKIE)?.value ?? null;
}
