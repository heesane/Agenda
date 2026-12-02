"use client";
// 데스크톱 앱(Tauri)에서 바깥 링크·Google 로그인을 사용자 기본 브라우저로 여는 도우미.
// v0.0.4 부터 opener·deep-link 플러그인이 들어 있다. 그 전 앱에서는 false 를 돌려줘 예전 방식(앱 안 이동)으로 둔다.
import { isTauri } from "./env";

const MIN_VERSION = [0, 0, 4];

export function isVersionAtLeast(version: string, min: number[]): boolean {
  const v = version.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < min.length; i++) {
    if ((v[i] ?? 0) !== min[i]) return (v[i] ?? 0) > min[i];
  }
  return true;
}

/** 이 앱이 기본 브라우저로 열고 agenda:// 로 돌아오는 흐름을 지원하는지 */
export async function canUseSystemBrowser(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { getVersion } = await import("@tauri-apps/api/app");
    return isVersionAtLeast(await getVersion(), MIN_VERSION);
  } catch {
    return false;
  }
}

/** 기본 브라우저로 연다. 열지 못하면 false */
export async function openInSystemBrowser(url: string): Promise<boolean> {
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
    return true;
  } catch {
    return false;
  }
}
