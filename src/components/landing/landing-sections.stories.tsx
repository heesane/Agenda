import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import Link from "next/link";
import { AccountCta } from "./account-link";
import { Faq } from "./faq";
import { FlowSteps } from "./flow-steps";
import { GoogleDataNote } from "./google-data-note";
import { Platforms } from "./platforms";
import { SharedTripSample } from "./shared-trip-sample";

/** 소개 페이지 섹션 조각. 실제 페이지처럼 .landing 토큰 안에서 그린다 */
const meta = {
  title: "소개 페이지/섹션",
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** 휴대폰 폭(767px 이하)에서는 넘기는 카드가 되고, 화면에 들어온 카드 견본이 한 번 움직인다. 툴바에서 뷰포트를 휴대폰으로 바꿔 본다 */
export const 쓰는순서: Story = {
  name: "하루를 적고 챙기는 순서",
  render: () => (
    <div className="landing overflow-hidden bg-[var(--ink-paper-2)] px-5 py-8 md:px-8">
      <FlowSteps />
    </div>
  ),
};

export const 공유일정견본: Story = {
  name: "함께 쓰는 일정 견본",
  render: () => (
    <div className="landing w-[480px] max-w-full p-4">
      <SharedTripSample />
    </div>
  ),
};

export const 자주묻는질문: Story = {
  name: "자주 묻는 질문",
  render: () => (
    <div className="landing max-w-3xl bg-[var(--ink-paper-2)] p-6">
      <Faq />
    </div>
  ),
};

/** Storybook 에는 Supabase 세션이 없어서 늘 로그인 전 모습이다. 로그인하면 버튼은 "들어가기", 문장은 signedIn 쪽으로 바뀐다 */
export const 계정버튼: Story = {
  name: "계정 버튼 (로그인 전)",
  render: () => (
    <div className="landing flex flex-col gap-10 p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <AccountCta
          className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[var(--ink-ink)] px-5 text-[15px] font-semibold text-[var(--ink-paper)]"
          signedOut={
            <Link href="/signup" className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[var(--ink-rule)] px-5 text-[15px] font-semibold text-[var(--ink-ink)]">
              이메일로 가입하기
            </Link>
          }
          signedIn={<span className="text-[14px] text-[var(--ink-muted)]">로그인돼 있어요. 바로 오늘 화면으로 가요.</span>}
        />
      </div>
      <div className="flex items-center justify-between gap-5">
        <AccountCta
          layout="closing"
          className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[var(--ink-ink)] px-5 text-[15px] font-semibold text-[var(--ink-paper)]"
          signedOut={<p className="text-[22px] font-bold text-[var(--ink-ink)]">처음이면 가입부터, 계정이 있으면 로그인해서 이어서 써요.</p>}
          signedIn={<p className="text-[22px] font-bold text-[var(--ink-ink)]">오늘 할 일부터 이어서 봐요.</p>}
        />
      </div>
    </div>
  ),
};

/** OAuth 심사용 Google 데이터 안내. 접지 않고 펼친 채로 둔다 */
export const 구글데이터안내: Story = {
  name: "Google 캘린더 정보 안내",
  render: () => (
    <div className="landing max-w-5xl p-6">
      <GoogleDataNote />
    </div>
  ),
};

/** 어디서든 써요: 웹·Mac·Windows 앱·휴대폰. 장점 옆에 걸리는 점(서명 안 한 앱, iPhone 알림 조건, Linux 없음)도 같이 보인다 */
export const 어디서든: Story = {
  name: "어디서든 써요",
  render: () => (
    <div className="landing max-w-5xl bg-[var(--ink-paper-2)] p-6">
      <Platforms />
    </div>
  ),
};
