"use client";
// 설치된 데스크톱 앱(Tauri)에서만 보이는 버전·업데이트 줄. 로그아웃 아래에 작게 둔다.
// 최신 버전은 updater 가 GitHub 최신 릴리스의 latest.json 을 읽어 정한다. 더 새 게 없으면 지금 버전이 최신이다.
// 받기 → 설치 → 다시 시작. 파일은 tauri.conf.json 의 공개 키로 서명을 확인한 것만 설치된다.
import Link from "next/link";
import { useEffect, useState } from "react";
import { CircleCheck, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { Update } from "@tauri-apps/plugin-updater";
import { Button } from "@/components/ui/button";
import { isTauri } from "@/lib/tauri/env";

type State =
  | { kind: "checking" }
  | { kind: "latest" }
  | { kind: "available"; update: Update }
  | { kind: "installing"; percent: number | null }
  | { kind: "error" };

export function AppUpdateRow() {
  const [current, setCurrent] = useState<string | null>(null);
  const [state, setState] = useState<State>({ kind: "checking" });

  const check = async () => {
    setState({ kind: "checking" });
    try {
      const { check: checkUpdate } = await import("@tauri-apps/plugin-updater");
      const update = await checkUpdate();
      setState(update ? { kind: "available", update } : { kind: "latest" });
    } catch {
      setState({ kind: "error" });
    }
  };

  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    void import("@tauri-apps/api/app")
      .then((m) => m.getVersion())
      .then((v) => {
        if (alive) setCurrent(v);
      })
      .catch(() => {});
    // 첫 확인. check() 는 비동기라 상태는 결과가 올 때 바뀐다
    void (async () => {
      try {
        const { check: checkUpdate } = await import("@tauri-apps/plugin-updater");
        const update = await checkUpdate();
        if (alive) setState(update ? { kind: "available", update } : { kind: "latest" });
      } catch {
        if (alive) setState({ kind: "error" });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!isTauri()) return null;

  const install = async (update: Update) => {
    let total = 0;
    let got = 0;
    setState({ kind: "installing", percent: null });
    try {
      await update.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        else if (e.event === "Progress") {
          got += e.data.chunkLength;
          setState({ kind: "installing", percent: total ? Math.min(100, Math.round((got / total) * 100)) : null });
        }
      });
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "업데이트하지 못했어요");
      setState({ kind: "available", update });
    }
  };

  const latest =
    state.kind === "available" ? `v${state.update.version}` : state.kind === "latest" ? (current ? `v${current}` : "…") : state.kind === "checking" ? "확인 중" : state.kind === "error" ? "확인 못 함" : "…";

  return (
    <div className="-mt-7 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
      <p className="flex flex-wrap items-center gap-1 tabular">
        {state.kind === "latest" && current && <CircleCheck className="size-3.5 text-habit" aria-label="최신 버전" />}
        앱 버전 {current ? `v${current}` : "…"} · 최신 {latest}
        {state.kind === "error" && (
          <>
            {" · "}
            {/* v0.0.1 처럼 업데이트 기능이 없는 앱이면 여기로 온다. 새 버전을 한 번 직접 받아야 한다 */}
            <Link href="/downloads" className="underline underline-offset-2 hover:text-foreground">
              내려받기에서 새로 받기
            </Link>
          </>
        )}
      </p>
      <div className="flex items-center gap-1.5">
        {(state.kind === "latest" || state.kind === "error" || state.kind === "checking") && (
          <Button size="icon-sm" variant="ghost" aria-label="업데이트 다시 확인" title="다시 확인" disabled={state.kind === "checking"} onClick={() => void check()}>
            <RefreshCw className={state.kind === "checking" ? "animate-spin motion-reduce:animate-none" : undefined} />
          </Button>
        )}
        <Button
          size="sm"
          variant={state.kind === "available" ? "default" : "outline"}
          className="h-7 px-2.5 text-xs"
          disabled={state.kind !== "available"}
          onClick={() => state.kind === "available" && void install(state.update)}
        >
          {state.kind === "installing" ? (state.percent === null ? "받는 중" : `받는 중 ${state.percent}%`) : "업데이트"}
        </Button>
      </div>
    </div>
  );
}
