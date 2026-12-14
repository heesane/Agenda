// 게스트(로그인 없이 닉네임으로 공유 일정에 들어온 사람) 공통 규칙. 서버·브라우저 둘 다 쓴다.

export const NICKNAME_MAX = 20;

/** 게스트가 쓸 수 있는 앱 화면: 공유 링크와 공유 일정뿐 */
export function isGuestPath(path: string): boolean {
  return path.startsWith("/s/") || path.startsWith("/shared/");
}
