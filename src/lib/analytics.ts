const pages = new Map([
  ["/", "홈"],
  ["/downloads", "앱 내려받기"],
  ["/privacy", "개인정보처리방침"],
  ["/login", "로그인"],
  ["/signup", "회원가입"],
  ["/today", "오늘"],
  ["/calendar", "캘린더"],
  ["/lists", "목록"],
  ["/chat", "채팅"],
  ["/settings", "설정"],
]);

export function analyticsPage(url: URL) {
  const title = pages.get(url.pathname);
  if (!title || !["https://nanal.me", "https://www.nanal.me"].includes(url.origin)) return null;
  return { page_location: url.origin + url.pathname, page_title: title + " · 나날" };
}
