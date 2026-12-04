// 검색엔진·공유에 쓰는 사이트 대표 주소. 미리보기 배포(agenda-…-heesanes-projects.vercel.app)가 아니라 운영 주소를 가리킨다.
// 도메인을 바꾸면 NEXT_PUBLIC_SITE_URL 만 넣으면 된다 (src-tauri/src/lib.rs 의 APP_ORIGINS 도 같이 본다).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://agenda-one-tau-42.vercel.app").replace(/\/+$/, "");
