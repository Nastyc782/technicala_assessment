import { NextRequest, NextResponse } from "next/server";
import { authorizationError, clearSessionCookies, revokeSession } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  revokeSession(request);
  const response = NextResponse.json({ success: true });
  clearSessionCookies(response);
  return response;
}
