// 로그인·가입 뒤에 돌아갈 곳. 열린 리다이렉트를 막으려고 같은 사이트 경로만 받는다.
// 인증 메일은 next 에 전체 주소({{ .RedirectTo }})를 실어 오므로, origin 이 같으면 경로만 꺼내 쓴다.
const FALLBACK = "/today";

export function safeNextPath(raw: string | null | undefined, origin?: string): string {
  if (!raw) return FALLBACK;
  if (raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\")) return raw === "/" ? FALLBACK : raw;
  if (!origin) return FALLBACK;
  try {
    const url = new URL(raw);
    if (url.origin !== origin) return FALLBACK;
    const path = `${url.pathname}${url.search}`;
    return path === "/" ? FALLBACK : path;
  } catch {
    return FALLBACK;
  }
}
