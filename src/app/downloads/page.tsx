import type { Metadata } from "next";
import Link from "next/link";
import { AccountLink } from "@/components/landing/account-link";
import { DownloadChoices } from "@/components/landing/download-choices";
import { openGraph } from "@/lib/site";
import { formatReleaseDate, pickAssets, RELEASES_URL } from "@/lib/downloads";
import { getLatestRelease } from "./release";

const DESCRIPTION = "나날 데스크톱 앱을 내려받아요. 트레이에 머물고, 로그인하면 자동으로 열리고, 운영체제 알림으로 알려 줘요.";

export const metadata: Metadata = {
  title: "데스크톱 앱",
  description: DESCRIPTION,
  alternates: { canonical: "/downloads" },
  openGraph: openGraph("/downloads", "나날 데스크톱 앱", DESCRIPTION),
};

/*
  로그인 없이 열린다 (proxy 의 PUBLIC_PATHS). 데스크톱 앱(Tauri, 배포된 웹 앱을 띄우는 껍데기)을 내려받는 곳.
  파일은 GitHub 최신 릴리스(heesane/Agenda)에서 고른다. 1시간 캐시 (./release.ts).
  릴리스를 못 읽으면 GitHub 릴리스 페이지 링크로 대신한다. 디자인은 소개 페이지(/)와 같은 .landing ink 토큰.
*/

const C = "mx-auto w-full max-w-[1120px] px-5 md:px-8";
const BTN = "inline-flex min-h-11 items-center justify-center rounded-[10px] px-5 text-[15px] font-semibold transition-opacity";

export default async function DownloadsPage() {
  const release = await getLatestRelease();
  const assets = pickAssets(release);
  const date = formatReleaseDate(release?.published_at ?? null);

  return (
    <div className="landing flex min-h-dvh flex-col">
      <header className={`${C} flex h-16 items-center justify-between`}>
        <nav aria-label="사이트" className="flex items-center gap-5">
          <Link href="/" className="inline-flex min-h-11 items-center text-[17px] font-bold tracking-[-0.02em] text-[var(--ink-ink)]">
            나날
          </Link>
          <Link href="/downloads" aria-current="page" className="hidden min-h-11 items-center text-[14px] sm:inline-flex font-medium text-[var(--ink-ink)] transition-colors hover:text-[var(--ink-ink)]">
            데스크톱 앱
          </Link>
        </nav>
        <AccountLink className={`${BTN} min-h-10 border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] px-4 text-[14px] text-[var(--ink-ink)] hover:bg-[var(--ink-paper-3)]`} />
      </header>

      <main className="flex-1">
        <section className={`${C} pt-8 pb-12 md:pt-14`}>
          <h1 className="text-[clamp(32px,5.4vw,52px)] leading-[1.1] font-bold tracking-[-0.04em] text-[var(--ink-ink)]">데스크톱 앱</h1>
          <p className="mt-5 max-w-[34rem] text-[17px] leading-[1.6]">웹 앱과 같은 화면을 컴퓨터의 앱 창으로 열어요. 브라우저 탭과 다른 점은 세 가지예요.</p>
          <ul className="mt-6 max-w-[40rem] divide-y divide-[var(--ink-rule)] border-y border-[var(--ink-rule)] text-[16px] leading-[1.6]">
            <li className="py-3">
              <span className="font-semibold text-[var(--ink-ink)]">트레이에 머물러요.</span> 창을 닫으면 꺼지지 않고 트레이로 숨어요.
            </li>
            <li className="py-3">
              <span className="font-semibold text-[var(--ink-ink)]">컴퓨터에 로그인하면 자동으로 열려요.</span>
            </li>
            <li className="py-3">
              <span className="font-semibold text-[var(--ink-ink)]">운영체제 알림으로 알려 줘요.</span>
            </li>
          </ul>
        </section>

        <section aria-label="내려받기" className={`${C} pb-16 md:pb-24`}>
          {release ? (
            <p className="mb-5 text-[14px] text-[var(--ink-muted)]">
              최신 버전 <span className="tabular font-semibold text-[var(--ink-ink)]">{release.tag_name}</span>
              {date && <>, {date}에 올렸어요</>}.{" "}
              <a href={RELEASES_URL} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-[var(--ink-ink)] underline underline-offset-4">
                모든 버전 보기
              </a>
            </p>
          ) : (
            <div role="status" className="mb-5 rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] p-5 text-[15px] leading-[1.6]">
              지금은 내려받기 정보를 불러오지 못했어요. 설치 파일은{" "}
              <a href={RELEASES_URL} target="_blank" rel="noreferrer" className="font-semibold text-[var(--ink-ink)] underline underline-offset-4">
                GitHub 릴리스 페이지
              </a>
              에서 받을 수 있어요.
            </div>
          )}
          <DownloadChoices assets={assets} hasRelease={release !== null} />
        </section>
      </main>

      <footer className="border-t border-[var(--ink-rule)]">
        <div className={`${C} flex flex-wrap items-center justify-between gap-3 py-6 text-[14px] text-[var(--ink-muted)]`}>
          <span>나날</span>
          <nav aria-label="바닥글" className="flex gap-5">
            <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-[var(--ink-ink)]">
              개인정보처리방침
            </Link>
            <a href="https://github.com/heesane/Agenda" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center hover:text-[var(--ink-ink)]">
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
