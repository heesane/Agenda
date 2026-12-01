// Tauri 데스크톱 창 안에서 도는지. withGlobalTauri 를 켜 두면 window.__TAURI__ 가 생긴다.
export function isTauri(): boolean {
  return typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);
}

export function desktopPlatform(): "windows" | "mac" | null {
  if (!isTauri()) return null;
  return /Windows/i.test(navigator.userAgent) ? "windows" : "mac";
}
