import "server-only";
// /auth/* Route Handler 공통. 세션 쿠키를 건드리는 요청은 같은 사이트에서 온 것만 받는다 (CSRF).
// SameSite=Lax 쿠키라 다른 사이트의 POST 에는 원래 세션이 안 실리지만, 로그인처럼 세션 없이도 의미 있는 요청까지 막는다.
import { NextResponse, type NextRequest } from "next/server";

export const noStore = { "Cache-Control": "no-store" };

export function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: noStore });
}

/** Origin 이 없거나(같은 출처 GET 등) 이 서버와 같을 때만 true. Sec-Fetch-Site 가 cross-site 면 거절 */
export function isSameOrigin(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  return !origin || origin === request.nextUrl.origin;
}
