// 검색엔진·공유에 쓰는 사이트 대표 주소. 미리보기 배포(agenda-…-heesanes-projects.vercel.app)가 아니라 운영 주소를 가리킨다.
// 2026-12-15 부터 nanal.me. 예전 주소 agenda-one-tau-42.vercel.app 은 설치된 데스크톱 앱이 아직 띄우고 있어서 계속 열어 둔다 (src-tauri)
// 도메인을 바꾸면 NEXT_PUBLIC_SITE_URL 만 넣으면 된다 (src-tauri/src/lib.rs 의 APP_ORIGINS 도 같이 본다).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nanal.me").replace(/\/+$/, "");

export const SITE_NAME = "나날";

/** 공개 페이지의 openGraph. 페이지가 openGraph 를 넣으면 부모 것을 통째로 덮어써서, 공통 값을 여기서 합쳐 준다. 이미지는 app/opengraph-image.png 가 자동으로 붙는다 */
export function openGraph(path: string, title: string, description: string) {
  return { type: "website" as const, siteName: SITE_NAME, locale: "ko_KR", url: path, title, description };
}
