import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// 로그인 없이 볼 수 있는 공개 페이지만 싣는다. 앱 화면(/today 등)은 로그인해야 보여서 넣지 않는다.
// 수정 시각은 정확히 모르니 lastModified 를 넣지 않는다 (틀린 값보다 없는 게 낫다).
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/signup`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/downloads`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
