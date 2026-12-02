// GitHub 최신 릴리스를 서버에서 읽는다. 토큰 없이 공개 API (비인증 한도: IP당 시간당 60회).
// 캐시: Cache Components 의 'use cache' + cacheLife (node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md,
// 03-api-reference/04-functions/cacheLife.md 의 "Conditional cache lifetimes").
// 받았으면 'hours'(1시간마다 뒤에서 새로 받기), 실패·릴리스 없음이면 'minutes'(1분 뒤 다시 시도)로 짧게 둔다.
import { cacheLife } from "next/cache";
import type { Release } from "@/lib/downloads";

const LATEST_URL = "https://api.github.com/repos/heesane/Agenda/releases/latest";

export async function getLatestRelease(): Promise<Release | null> {
  "use cache";
  try {
    const res = await fetch(LATEST_URL, {
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`GitHub ${res.status}`); // 404 = 아직 게시된 릴리스 없음
    const raw = (await res.json()) as Partial<Release>;
    if (typeof raw.tag_name !== "string" || !Array.isArray(raw.assets)) throw new Error("unexpected shape");
    cacheLife("hours");
    // 캐시에는 쓰는 필드만 남긴다
    return {
      tag_name: raw.tag_name,
      published_at: typeof raw.published_at === "string" ? raw.published_at : null,
      assets: raw.assets
        // 내려받기 주소는 GitHub 것만
        .filter((a) => a && typeof a.name === "string" && typeof a.browser_download_url === "string" && a.browser_download_url.startsWith("https://github.com/"))
        .map((a) => ({ name: a.name, size: Number(a.size) || 0, browser_download_url: a.browser_download_url })),
    };
  } catch {
    cacheLife("minutes");
    return null;
  }
}
