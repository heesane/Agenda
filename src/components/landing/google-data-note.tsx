// 소개 페이지의 Google 캘린더 데이터 안내. Google OAuth 심사는 홈페이지에서 "왜 사용자 데이터가 필요한지"를
// 바로 볼 수 있기를 바라서, FAQ 처럼 접지 않고 펼친 채로 둔다 (2026-12-02, 심사가 끝날 때까지는 빼지 않는다).
// 지금은 calendar.readonly 만 쓴다. 나중에 쓰기를 넣으면 이 안내·FAQ·개인정보처리방침을 같이 고친다.
import Link from "next/link";
import { GoogleMark } from "@/components/common/google-mark";

const POINTS = [
  {
    title: "지금은 읽기만 해요",
    body: (
      <>
        <code className="text-[14px]">calendar.readonly</code> 권한으로 기본 캘린더의 지난 1주부터 앞으로 60일까지 일정 제목, 시각, 장소, 설명을 읽어요. Google 캘린더에 쓰거나 고치는 기능은 아직 없어요.
      </>
    ),
  },
  {
    title: "이 앱 화면과 알림에만 써요",
    body: "가져온 일정은 캘린더와 오늘 화면에 G 표시로 보여 주고, 일정 전 알림을 보낼 때 써요. 다른 곳에 팔거나 넘기지 않고, 광고나 AI 모델 학습에 쓰지 않아요.",
  },
  {
    title: "설정에서 바로 끊을 수 있어요",
    body: "끊기를 누르면 저장된 Google 토큰을 지우고, 5분마다 하던 가져오기도 멈춰요. 회원 탈퇴를 하면 Google 쪽 앱 권한까지 회수해요.",
  },
];

export function GoogleDataNote() {
  return (
    <div>
      <h2 id="google" className="flex items-center gap-2.5 text-[clamp(22px,3vw,26px)] leading-[1.2] font-bold tracking-[-0.03em] text-[var(--ink-ink)]">
        <GoogleMark className="size-5" title="Google" />
        Google 캘린더 정보를 쓰는 방법
      </h2>
      <ul className="mt-8 grid gap-6 md:grid-cols-3 md:gap-8">
        {POINTS.map((p) => (
          <li key={p.title} className="border-t border-[var(--ink-rule)] pt-4">
            <p className="text-[16px] font-semibold text-[var(--ink-ink)]">{p.title}</p>
            <p className="mt-2 text-[15px] leading-[1.65]">{p.body}</p>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-[14px] leading-[1.6] text-[var(--ink-muted)]">
        Google API에서 받은 정보는{" "}
        <a className="underline underline-offset-4 hover:text-[var(--ink-ink)]" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Google API 서비스 사용자 데이터 정책
        </a>
        의 제한적 사용(Limited Use) 요건에 따라 다뤄요. 자세한 내용은{" "}
        <Link href="/privacy" className="font-semibold text-[var(--ink-ink)] underline underline-offset-4">
          개인정보처리방침
        </Link>
        에 있어요.
      </p>
    </div>
  );
}
