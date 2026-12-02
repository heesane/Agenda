// 소개 페이지 "어디서든 써요". 웹·데스크톱 앱(Tauri)·휴대폰(홈 화면 앱, PWA)에서 같은 계정을 쓴다는 것.
// 장점만 말하지 않고 걸리는 점도 같이 적는다 (2026-12-02 Ted):
//  - 데스크톱 앱은 macOS·Windows 만, 코드 서명을 안 해서 처음 열 때 OS 경고가 뜬다 (여는 방법은 download-choices)
//  - 휴대폰은 앱스토어 앱이 아니라 홈 화면에 추가하는 웹 앱. iPhone 알림은 iOS 16.4 이상 + 홈 화면에 추가한 앱에서만
//  - Linux 앱은 없다 (브라우저로는 된다)
// 내려받기는 세게 밀지 않고 /downloads 링크 하나만 둔다.
import Link from "next/link";
import { ArrowUpRight, Globe, Monitor, Smartphone } from "lucide-react";

const PLATFORMS = [
  {
    icon: Globe,
    title: "웹 브라우저",
    body: "설치 없이 주소만 열면 돼요. 알림을 켠 브라우저로 웹 푸시가 와요.",
    note: "Chrome, Edge, Safari, Firefox에서 열려요.",
  },
  {
    icon: Monitor,
    title: "Mac·Windows 앱",
    body: "창을 닫아도 트레이에 남고, 컴퓨터를 켜면 같이 열려요. 알림은 운영체제 알림으로 와요.",
    note: "아직 코드 서명을 안 해서 처음 열 때 경고가 떠요. 여는 방법은 내려받기 페이지에 있어요.",
  },
  {
    icon: Smartphone,
    title: "휴대폰",
    body: "브라우저에서 '홈 화면에 추가'하면 앱처럼 열리고, 오른쪽 아래 + 버튼으로 바로 적어요.",
    note: "앱스토어 앱은 아직 없어요. iPhone 알림은 iOS 16.4 이상, 홈 화면에 추가한 앱에서만 와요.",
  },
] as const;

export function Platforms() {
  return (
    <div>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 id="platforms" className="text-[clamp(24px,3.4vw,32px)] leading-[1.15] font-bold tracking-[-0.03em] text-[var(--ink-ink)]">
            어디서든 같은 일정을 봐요
          </h2>
          <p className="mt-4 max-w-[34rem] text-[17px] leading-[1.6]">같은 계정으로 들어가면 컴퓨터에서 적은 일정이 휴대폰에도 바로 보여요.</p>
        </div>
        <Link
          href="/downloads"
          className="group -mx-2 inline-flex min-h-11 shrink-0 items-center gap-1 self-start rounded-lg px-2 text-[15px] font-semibold text-[var(--ink-ink)] transition-colors hover:bg-[var(--ink-paper-3)] focus-visible:ring-2 focus-visible:ring-[var(--ink-focus)] focus-visible:outline-none md:self-auto"
        >
          데스크톱 앱 내려받기
          <ArrowUpRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none" />
        </Link>
      </div>
      <ul className="mt-10 grid gap-6 md:grid-cols-3 md:gap-8">
        {PLATFORMS.map(({ icon: Icon, title, body, note }) => (
          <li key={title} className="flex flex-col border-t border-[var(--ink-rule)] pt-5">
            <p className="flex items-center gap-2 text-[17px] font-semibold text-[var(--ink-ink)]">
              <Icon aria-hidden className="size-[18px] text-[var(--ink-muted)]" />
              {title}
            </p>
            <p className="mt-2 text-[15px] leading-[1.65]">{body}</p>
            <p className="mt-3 text-[14px] leading-[1.6] text-[var(--ink-muted)]">{note}</p>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-[14px] text-[var(--ink-muted)]">Linux용 앱은 없어요. 브라우저로 열면 똑같이 쓸 수 있어요.</p>
    </div>
  );
}
