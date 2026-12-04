import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// 공개 페이지(/ · /downloads · /privacy)만 긁게 하고, 로그인 뒤 앱 화면과 인증 라우트는 막는다.
// 미리보기 배포는 운영이 아니라서 전부 막는다 (VERCEL_ENV 는 Vercel 이 넣는다).
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/auth/", "/login", "/offline", "/today", "/calendar", "/chat", "/lists", "/settings", "/shared", "/s/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
