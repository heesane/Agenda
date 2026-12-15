import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

// Supabase 세션 쿠키를 갱신하고, 로그인 안 했으면 /login 으로 보낸다.
// 데모 모드(Supabase 환경 변수 없음)에서는 아무것도 하지 않는다.
// robots.txt·sitemap.xml·llms.txt 는 검색엔진·AI 크롤러가 로그인 없이 읽어야 해서 matcher 에서 뺀다.
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|sw.js|manifest.webmanifest|robots.txt|sitemap.xml|llms.txt|google[0-9a-f]+\\.html|.*\\.(?:png|svg|jpg|webp|woff2)$).*)"],
};
