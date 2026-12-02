// /downloads 페이지의 순수 함수들. GitHub 릴리스에서 OS별 설치 파일을 고르고, 방문자 OS를 가늠한다.
// 네트워크·브라우저 객체를 만지지 않아서 vitest 로 바로 검사한다 (tests/app.test.ts).

export const RELEASES_URL = "https://github.com/heesane/Agenda/releases";

/** GitHub REST `releases/latest` 응답에서 쓰는 부분만 */
export interface ReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
}
export interface Release {
  tag_name: string;
  published_at: string | null;
  assets: ReleaseAsset[];
}

export interface PickedAssets {
  mac?: ReleaseAsset;
  windowsExe?: ReleaseAsset;
  windowsMsi?: ReleaseAsset;
}

const ends = (a: ReleaseAsset, ext: string) => a.name.toLowerCase().endsWith(ext);

/** 릴리스에서 .dmg / .exe(NSIS) / .msi 를 하나씩 고른다. 서명 파일(.sig)은 끝이 달라서 걸리지 않는다. */
export function pickAssets(release: Release | null | undefined): PickedAssets {
  const assets = release?.assets ?? [];
  const dmgs = assets.filter((a) => ends(a, ".dmg"));
  const exes = assets.filter((a) => ends(a, ".exe"));
  const msis = assets.filter((a) => ends(a, ".msi"));
  return {
    // Intel·Apple 실리콘 둘 다 되는 universal 을 먼저
    mac: dmgs.find((a) => /universal/i.test(a.name)) ?? dmgs[0],
    // NSIS 기본 이름은 *_x64-setup.exe
    windowsExe: exes.find((a) => /setup/i.test(a.name)) ?? exes[0],
    windowsMsi: msis[0],
  };
}

/** 바이트 → "12.3MB" (Finder·탐색기처럼 1MB = 1,000,000바이트) */
export function formatSize(bytes: number): string {
  const mb = bytes / 1_000_000;
  return `${mb < 0.1 ? "0.1" : mb.toFixed(1)}MB`;
}

/** "2026-12-02T03:00:00Z" → "2026년 12월 2일" (한국 시간) */
export function formatReleaseDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric" }).format(d);
}

export type DesktopOs = "mac" | "windows" | "other";

/**
 * 방문자 OS. platform 은 navigator.userAgentData?.platform ("macOS", "Windows", "Android" ...), 없으면 userAgent 로 본다.
 * iPadOS 는 userAgent 가 Mac 과 같아서 터치 지점 수(maxTouchPoints)로 가른다.
 */
export function detectOs(platform: string | null | undefined, ua: string | null | undefined, touchPoints = 0): DesktopOs {
  const p = (platform ?? "").toLowerCase();
  if (p) {
    if (p === "macos") return touchPoints > 1 ? "other" : "mac";
    if (p === "windows") return "windows";
    return "other";
  }
  const u = (ua ?? "").toLowerCase();
  // 모바일을 먼저: iPhone UA 에도 "Mac OS X", Android UA 에도 "Linux" 가 들어 있다
  if (/iphone|ipad|ipod|android|mobile/.test(u)) return "other";
  if (u.includes("windows")) return "windows";
  if (u.includes("macintosh") || u.includes("mac os x")) return touchPoints > 1 ? "other" : "mac";
  return "other";
}
