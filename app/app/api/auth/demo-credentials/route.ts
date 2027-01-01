import { NextRequest, NextResponse } from "next/server";

export function GET(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0].toLowerCase();
  if (process.env.NODE_ENV !== "development" ||
      (host !== "localhost" && host !== "127.0.0.1")) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const email = process.env.DEMO_LOGIN_EMAIL;
  const password = process.env.DEMO_LOGIN_PASSWORD;
  if (!email || !password) return NextResponse.json({ error: "Not found." }, { status: 404 });

  return NextResponse.json({ email, password }, { headers: { "Cache-Control": "no-store" } });
}
