"use client";
// /downloads 의 macOS·Windows 카드. 서버 렌더에선 OS를 모르니 macOS, Windows 순서로 똑같이 그리고,
// 브라우저에서 OS를 알면 그 카드를 앞으로 옮기고 "이 컴퓨터" 표시를 붙인다.
// useSyncExternalStore 의 서버 스냅숏(null)으로 hydrate 한 뒤 바꾸므로 hydration 불일치가 없다 (hero-demo 와 같은 방식).
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { type DesktopOs, detectOs, formatSize, type PickedAssets, RELEASES_URL, type ReleaseAsset } from "@/lib/downloads";

const BTN = "inline-flex min-h-11 items-center justify-center rounded-[10px] px-5 text-[15px] font-semibold transition-opacity";
const PRIMARY = `${BTN} bg-[var(--ink-ink)] text-[var(--ink-paper)] hover:opacity-85`;
const SECONDARY = `${BTN} border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] text-[var(--ink-ink)] hover:bg-[var(--ink-paper-3)]`;
const CARD = "flex min-w-0 flex-col rounded-[12px] border bg-[var(--ink-paper)] p-6 md:p-7";

const noopSubscribe = () => () => {};
let cachedOs: DesktopOs | null = null;
function getOs(): DesktopOs {
  if (cachedOs) return cachedOs;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  cachedOs = detectOs(nav.userAgentData?.platform, nav.userAgent, nav.maxTouchPoints);
  return cachedOs;
}

export function DownloadChoices({ assets, hasRelease }: { assets: PickedAssets; hasRelease: boolean }) {
  const os = useSyncExternalStore(noopSubscribe, getOs, () => null);
  const order: ("mac" | "windows")[] = os === "windows" ? ["windows", "mac"] : ["mac", "windows"];

  return (
    <div className="flex flex-col gap-6">
      {os === "other" && (
        <div className="flex flex-col items-start gap-4 rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper-2)] p-6 md:flex-row md:items-center md:justify-between">
          <p className="text-[16px] leading-[1.6]">
            데스크톱 앱은 Mac과 Windows용이에요. 이 기기에서는 웹 앱을 열고, 휴대폰이라면 홈 화면에 추가해서 앱처럼 쓸 수 있어요.
          </p>
          <Link href="/today" className={`${PRIMARY} shrink-0`}>
            웹 앱 열기
          </Link>
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        {order.map((p) =>
          p === "mac" ? (
            <MacCard key="mac" asset={assets.mac} hasRelease={hasRelease} current={os === "mac"} />
          ) : (
            <WindowsCard key="windows" exe={assets.windowsExe} msi={assets.windowsMsi} hasRelease={hasRelease} current={os === "windows"} />
          ),
        )}
      </div>
    </div>
  );
}

function CardHead({ id, name, current }: { id: string; name: string; current: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="text-[22px] leading-[1.2] font-bold tracking-[-0.02em] text-[var(--ink-ink)]">
        {name}
      </h2>
      {current && (
        <span className="inline-flex h-7 items-center rounded-md bg-[var(--ink-in-soft)] px-2 text-[13px] font-semibold text-[var(--ink-in-soft-ink)]">이 컴퓨터: {name}</span>
      )}
    </div>
  );
}

function ext(a: ReleaseAsset) {
  return a.name.slice(a.name.lastIndexOf(".")).toLowerCase();
}

function AssetLink({ asset, label, primary }: { asset: ReleaseAsset; label: string; primary: boolean }) {
  return (
    <a href={asset.browser_download_url} download={asset.name} className={`${primary ? PRIMARY : SECONDARY} w-full text-center sm:w-auto`}>
      {label} ({ext(asset)}, {formatSize(asset.size)})
    </a>
  );
}

function ReleasesLink({ label }: { label: string }) {
  return (
    <a href={RELEASES_URL} target="_blank" rel="noreferrer" className={`${SECONDARY} w-full text-center sm:w-auto`}>
      {label}
    </a>
  );
}

function Steps({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-6 border-t border-[var(--ink-rule)] pt-5">
      <h3 className="text-[15px] font-semibold text-[var(--ink-ink)]">처음 열 때</h3>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-[1.6] marker:text-[var(--ink-muted)]">{children}</ol>
    </div>
  );
}

function MacCard({ asset, hasRelease, current }: { asset?: ReleaseAsset; hasRelease: boolean; current: boolean }) {
  return (
    <section aria-labelledby="dl-mac" className={`${CARD} ${current ? "border-[var(--ink-ink)]" : "border-[var(--ink-rule)]"}`}>
      <CardHead id="dl-mac" name="macOS" current={current} />
      <p className="mt-2 text-[15px] leading-[1.6] text-[var(--ink-muted)]">
        {asset && /universal/i.test(asset.name) ? "Apple 실리콘 Mac과 Intel Mac에서 모두 돌아가요." : "Mac용 설치 파일(.dmg)이에요."}
      </p>
      <div className="mt-5">
        {asset ? (
          <AssetLink asset={asset} label="macOS용 내려받기" primary />
        ) : (
          <>
            {hasRelease && <p className="mb-3 text-[15px]">이번 버전에는 macOS 파일이 없어요.</p>}
            <ReleasesLink label="GitHub 릴리스에서 macOS 파일 찾기" />
          </>
        )}
      </div>
      <Steps>
        <li>받은 .dmg 파일을 열고 Agenda를 응용 프로그램 폴더로 끌어다 놓아요.</li>
        <li>코드 서명을 하지 않은 앱이라 처음엔 macOS가 막아요. Finder에서 Agenda를 우클릭(또는 Control+클릭)하고 열기를 누른 뒤, 한 번 더 열기를 눌러요.</li>
        <li>그래도 막히면 시스템 설정 → 개인정보 보호 및 보안으로 가서 &ldquo;그래도 열기&rdquo;를 눌러요.</li>
      </Steps>
    </section>
  );
}

function WindowsCard({ exe, msi, hasRelease, current }: { exe?: ReleaseAsset; msi?: ReleaseAsset; hasRelease: boolean; current: boolean }) {
  const main = exe ?? msi;
  return (
    <section aria-labelledby="dl-windows" className={`${CARD} ${current ? "border-[var(--ink-ink)]" : "border-[var(--ink-rule)]"}`}>
      <CardHead id="dl-windows" name="Windows" current={current} />
      {main ? (
        <>
          <p className="mt-2 text-[15px] leading-[1.6] text-[var(--ink-muted)]">Windows용 설치 파일이에요.</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <AssetLink asset={main} label="Windows용 내려받기" primary />
            {exe && msi && <AssetLink asset={msi} label="MSI 설치 파일" primary={false} />}
          </div>
          <Steps>
            <li>받은 설치 파일을 실행해요.</li>
            <li>코드 서명을 하지 않은 앱이라 &ldquo;Windows의 PC 보호&rdquo; 창이 뜰 수 있어요. 추가 정보를 누르고 실행을 눌러요.</li>
          </Steps>
        </>
      ) : hasRelease ? (
        <div className="mt-2 flex flex-1 flex-col">
          <p className="text-[17px] font-semibold text-[var(--ink-ink)]">준비 중이에요</p>
          <p className="mt-2 text-[15px] leading-[1.6]">
            Windows용 앱은 아직 없어요. 그동안은 브라우저에서{" "}
            <Link href="/today" className="font-semibold text-[var(--ink-ink)] underline underline-offset-4">
              웹 앱
            </Link>
            을 써 주세요.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-[1.6] text-[var(--ink-muted)]">Windows용 파일이 있는지 GitHub 릴리스에서 확인해요.</p>
          <div className="mt-5">
            <ReleasesLink label="GitHub 릴리스에서 Windows 파일 찾기" />
          </div>
        </>
      )}
    </section>
  );
}
