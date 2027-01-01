import { NextRequest, NextResponse } from "next/server";
import { currentUser, csrfTokenFor } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const user = currentUser(request);
  const response = NextResponse.json({ user, csrfToken: user ? csrfTokenFor(request) : null });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
