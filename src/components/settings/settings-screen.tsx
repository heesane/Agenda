"use client";
import { PageSpinner, Spinner } from "@/components/ui/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarSync, CircleHelp, CloudSun, KeyRound, LogOut, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { formatTime } from "@shared/time.ts";
import { CHAT_MODELS, type UserSettings } from "@shared/types.ts";
import { PageHeader } from "@/components/common/page-header";
import { TimeField } from "@/components/common/time-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useSaveSettings, useSettings } from "@/lib/data/hooks";
import { LocalRepository } from "@/lib/data/local-repo";
import { useRepo } from "@/lib/data/provider";
import { connectGoogle, isGoogleCalendarEnabled } from "@/lib/gcal/connect";
import { RepoError } from "@/lib/data/repository";
import { GoogleMark } from "@/components/common/google-mark";
import { restartCoachMarks } from "@/components/shell/coach-marks";
import { AppUpdateRow } from "@/components/settings/app-update";
import { DeleteAccountButton } from "@/components/settings/delete-account";
import { currentPushSubscription, pushSupport, subscribeToPush, type PushSupport } from "@/lib/push/subscribe";
import { signOut } from "@/lib/supabase/session";
import { isTauri } from "@/lib/tauri/env";
import { cn } from "@/lib/utils";
import { isDesktopNotifyOn, setDesktopNotifyOn } from "@/lib/tauri/notify-pref";
import { roughPosition, setWeatherOn, useWeatherOn } from "@/lib/weather/weather";

export function SettingsScreen() {
  const { data: settings, isLoading } = useSettings();
  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageHeader title="설정" />
      <div className="flex flex-col gap-10 px-5 pb-16 md:px-8">
        {isLoading || !settings ? <PageSpinner label="설정을 불러오는 중이에요" /> : <SettingsForm settings={settings} />}
      </div>
    </div>
  );
}

function Group({ icon: Icon, title, description, tour, children }: { icon: React.ComponentType<{ className?: string }>; title: string; description?: string; tour?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} data-tour={tour}>
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        <Icon className="size-4 text-muted-foreground" /> {title}
      </h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4 divide-y rounded-xl border">{children}</div>
    </section>
  );
}

/** 외부 캘린더 한 줄: 서비스 로고, 이름과 연동 상태, 연동된 계정, 안내 */
function ProviderRow({
  logo,
  name,
  status,
  account,
  hint,
  children,
}: {
  logo: React.ReactNode;
  name: string;
  status?: "on" | "off";
  account?: string | null;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background" aria-hidden>
          {logo}
        </span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
            {name}
            {status && (
              <span className={cn("inline-flex items-center gap-1.5 text-xs font-normal", status === "on" ? "text-foreground" : "text-muted-foreground")}>
                <span className={cn("size-1.5 rounded-full", status === "on" ? "bg-habit" : "bg-muted-foreground/50")} aria-hidden />
                {status === "on" ? "연동됨" : "연동 안 됨"}
              </span>
            )}
          </p>
          {account && (
            <p className="truncate text-[13px] text-foreground/85" title={account}>
              {account}
            </p>
          )}
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:pl-3">{children}</div>
    </div>
  );
}

function Row({ label, hint, children, htmlFor }: { label: string; hint?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {label}
        </label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

function SettingsForm({ settings }: { settings: UserSettings }) {
  const repo = useRepo();
  const save = useSaveSettings();
  const qc = useQueryClient();
  const router = useRouter();

  const patch = (p: Partial<UserSettings>) => {
    const next = { ...settings, ...p };
    save.mutate(
      { chat_model: next.chat_model, planner_model: next.planner_model, ai_enabled: next.ai_enabled, quiet_from: next.quiet_from, quiet_to: next.quiet_to },
      { onError: () => toast.error("설정을 저장하지 못했어요") },
    );
  };

  return (
    <>
      <Group icon={KeyRound} title="AI" description="앱에는 공용 키가 없어요. 내 Claude 키를 넣으면 요금도 그 키로 나가요.">
        <ApiKeyRow last4={settings.key_last4} />
        <Row label="채팅 모델" htmlFor="chat-model">
          <ModelSelect id="chat-model" value={settings.chat_model} onChange={(v) => patch({ chat_model: v })} />
        </Row>
        <Row label="준비 알림 모델" hint="30분마다 앞으로 48시간을 보고 준비 알림을 잡아요" htmlFor="planner-model">
          <ModelSelect id="planner-model" value={settings.planner_model} onChange={(v) => patch({ planner_model: v })} />
        </Row>
        <Row label="AI 사용" hint="끄면 채팅 AI와 준비 알림만 멈춰요. 직접 추가·체크·정해진 알림은 그대로">
          <Switch checked={settings.ai_enabled} onCheckedChange={(v) => patch({ ai_enabled: v })} aria-label="AI 사용" />
        </Row>
      </Group>

      <Group icon={Bell} title="알림" tour="settings-alerts">
        <Row label="방해 금지 시간" hint="이 시간에는 AI 준비 알림을 잡지 않아요">
          <TimeField aria-label="방해 금지 시작" className="w-28" value={settings.quiet_from} onChange={(v) => patch({ quiet_from: v })} />
          <span className="text-muted-foreground">~</span>
          <TimeField aria-label="방해 금지 끝" className="w-28" value={settings.quiet_to} onChange={(v) => patch({ quiet_to: v })} />
        </Row>
        <PushRow />
      </Group>

      <Group icon={CalendarSync} tour="settings-google" title="외부 캘린더 연동" description="다른 캘린더의 일정을 나날에서 함께 봐요. 나날에서 만든 일정은 그 캘린더에도 생기고, 고치거나 옮기거나 지우면 그대로 반영돼요.">
        <GoogleRow settings={settings} />
      </Group>

      <Group icon={CloudSun} title="나리">
        <WeatherRow />
      </Group>

      <Group icon={CircleHelp} title="사용 가이드">
        <Row label="다시 보기" hint="처음 들어왔을 때 나온 화면 안내를 다시 보여 줘요">
          <Button variant="outline" size="sm" onClick={restartCoachMarks}>
            다시 보기
          </Button>
        </Row>
      </Group>

      <Group icon={repo.mode === "local" ? RotateCcw : LogOut} title={repo.mode === "local" ? "데모 데이터" : "계정"}>
        {repo.mode === "local" ? (
          <Row label="처음 상태로" hint="이 브라우저에 저장된 데모 데이터를 지우고 예시를 다시 넣어요">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                if (repo instanceof LocalRepository) await repo.reset();
                await qc.invalidateQueries();
                toast("데모 데이터를 다시 넣었어요");
              }}
            >
              초기화
            </Button>
          </Row>
        ) : (
          <Row label="로그아웃">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await signOut();
                qc.clear();
                router.replace("/login");
              }}
            >
              로그아웃
            </Button>
          </Row>
        )}
        {repo.mode !== "local" && (
          <Row label="회원 탈퇴" hint="계정과 모든 데이터를 바로 지워요. 되돌릴 수 없어요">
            <DeleteAccountButton />
          </Row>
        )}
      </Group>
      <AppUpdateRow />
    </>
  );
}

function ModelSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const known = CHAT_MODELS.some((m) => m.id === value);
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger id={id} className="w-48">
        <SelectValue>{(v: string) => CHAT_MODELS.find((m) => m.id === v)?.label ?? v}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {!known && <SelectItem value={value}>{value}</SelectItem>}
        {CHAT_MODELS.map((m) => (
          <SelectItem key={m.id} value={m.id}>
            {m.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ApiKeyRow({ last4 }: { last4: string | null }) {
  const repo = useRepo();
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);

  const saveKey = async () => {
    setBusy(true);
    try {
      const { last4: saved } = await repo.saveApiKey(key.trim());
      setKey("");
      toast.success(`키를 저장했어요 (…${saved})`);
      await qc.invalidateQueries({ queryKey: ["settings"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "키를 저장하지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  if (last4) {
    return (
      <Row label="Claude 키" hint="암호화해서 보관해요. 저장한 키는 다시 화면에 보여 주지 않아요">
        <code className="rounded bg-muted px-2 py-1 font-mono text-xs">sk-ant-…{last4}</code>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive"
          onClick={async () => {
            await repo.deleteApiKey();
            await qc.invalidateQueries({ queryKey: ["settings"] });
            toast("키를 지웠어요");
          }}
        >
          지우기
        </Button>
      </Row>
    );
  }
  return (
    <div className="flex flex-col gap-2 px-4 py-3.5">
      <label htmlFor="api-key" className="text-sm font-medium">
        Claude 키
      </label>
      <div className="flex gap-2">
        <Input id="api-key" type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-..." value={key} onChange={(e) => setKey(e.target.value)} />
        <Button onClick={() => void saveKey()} disabled={busy || !key.trim().startsWith("sk-ant-")}>
          {busy && <Spinner decorative />}
          {busy ? "확인 중" : "저장"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {repo.mode === "local" ? "데모 모드에서는 키를 저장하지 않고 규칙 기반으로 답해요." : "저장 전에 작은 호출로 키가 맞는지 확인해요. Anthropic Console에서 월 사용 한도를 걸어 두세요."}
      </p>
    </div>
  );
}

const PUSH_REASON: Record<Exclude<PushSupport, { ok: true }>["reason"], string> = {
  "no-sw": "이 브라우저는 서비스 워커를 지원하지 않아요",
  "no-push": "이 브라우저는 웹 푸시를 지원하지 않아요",
  "ios-not-installed": "iPhone은 Safari에서 공유 → '홈 화면에 추가'로 앱을 만든 뒤, 그 앱에서 켜 주세요 (iOS 16.4 이상)",
  "no-vapid": "아직 서버에서 알림을 보낼 준비가 안 됐어요. 지금은 이 기기 테스트 알림만 돼요",
  insecure: "HTTPS 에서만 알림을 켤 수 있어요",
};

function PushRow() {
  const repo = useRepo();
  const [busy, setBusy] = useState(false);
  /** null: 아직 확인 중 */
  const [on, setOn] = useState<boolean | null>(null);
  const desktop = isTauri();
  const support = typeof window === "undefined" ? ({ ok: false, reason: "no-sw" } as const) : pushSupport();

  // 지금 상태를 읽는다. 데스크톱은 이 기기 설정 + OS 권한, 웹은 권한 + 살아 있는 푸시 구독
  useEffect(() => {
    let alive = true;
    const read = async (): Promise<boolean> => {
      if (desktop) {
        if (!isDesktopNotifyOn()) return false;
        const mod = await import("@tauri-apps/plugin-notification");
        return mod.isPermissionGranted();
      }
      return (await currentPushSubscription()) !== null;
    };
    void read()
      .catch(() => false)
      .then((v) => {
        if (alive) setOn(v);
      });
    return () => {
      alive = false;
    };
  }, [desktop]);

  const enable = async () => {
    setBusy(true);
    try {
      if (desktop) {
        const mod = await import("@tauri-apps/plugin-notification");
        const ok = (await mod.isPermissionGranted()) || (await mod.requestPermission()) === "granted";
        if (!ok) throw new Error("OS 알림 권한을 켜 주세요");
        setDesktopNotifyOn(true);
        mod.sendNotification({ title: "나날", body: "데스크톱 알림이 켜졌어요" });
      } else {
        const sub = await subscribeToPush();
        await repo.registerPushDevice(sub, "web");
      }
      setOn(true);
      toast.success("이 기기 알림을 켰어요");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "알림을 켜지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      if (desktop) {
        setDesktopNotifyOn(false);
      } else {
        const sub = await currentPushSubscription();
        if (sub) {
          // 서버 기록을 먼저 지운다. 그래야 실패해도 구독이 남아 다시 끄기를 누를 수 있다
          await repo.unregisterPushDevice(sub.endpoint);
          await sub.unsubscribe();
        }
      }
      setOn(false);
      toast.success("이 기기 알림을 껐어요");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "알림을 끄지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  const unavailable = !desktop && !support.ok;
  return (
    <>
      <Row label="이 기기 알림" hint={desktop ? "앱이 트레이에 살아 있으면 정해진 시각에 OS 알림을 띄워요" : support.ok ? "이 기기로 웹 푸시를 받아요" : PUSH_REASON[support.reason]}>
        {on !== null && !unavailable && (
          <span className={cn("inline-flex items-center gap-1.5 text-xs", on ? "text-foreground" : "text-muted-foreground")} role="status">
            <span className={cn("size-1.5 rounded-full", on ? "bg-habit" : "bg-muted-foreground/50")} aria-hidden />
            {on ? "켜짐" : "꺼짐"}
          </span>
        )}
        {on ? (
          <Button size="sm" variant="outline" onClick={() => void disable()} disabled={busy}>
            끄기
          </Button>
        ) : (
          <Button size="sm" onClick={() => void enable()} disabled={busy || unavailable || on === null}>
            켜기
          </Button>
        )}
      </Row>
    </>
  );
}

/** /auth/callback 이 붙여 보낸 ?google= 결과를 토스트로. 값은 route.ts 의 GoogleResult 와 맞춘다 */
function showGoogleResult(result: string) {
  if (result === "connected") toast.success("Google Calendar를 연결했어요. 일정을 가져왔어요");
  else if (result === "pending") toast.success("Google Calendar를 연결했어요. 일정은 몇 분 안에 가져올게요");
  else if (result === "scope") toast.error("캘린더 권한이 빠졌어요. 다시 연결하고 Google 화면에서 캘린더 항목에 체크해 주세요", { duration: 10000 });
  else if (result === "denied") toast("Google 연결을 취소했어요. 언제든 다시 연결할 수 있어요");
  else if (result === "taken") toast.error("이 Google 계정은 이미 다른 나날 계정에 연결돼 있어요");
  else toast.error("Google 연결을 저장하지 못했어요. 다시 시도해 주세요");
}

function GoogleRow({ settings }: { settings: UserSettings }) {
  const repo = useRepo();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const connected = !isGoogleCalendarEnabled || Boolean(settings.google_secret_id);
  // 연동된 Google 계정 이메일. 세션이 HttpOnly 라 서버 라우트가 알려 준다 (/auth/google GET)
  const { data: account } = useQuery({
    queryKey: ["google-account"],
    enabled: isGoogleCalendarEnabled && repo.mode === "supabase" && Boolean(settings.google_secret_id),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const res = await fetch("/auth/google", { headers: { Accept: "application/json" } });
      if (!res.ok) return null;
      const body = (await res.json().catch(() => null)) as { email?: string | null } | null;
      return body?.email ?? null;
    },
  });

  // /auth/callback 이 ?google=connected|failed 를 붙여 돌려보낸다
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const result = params.get("google");
    if (!result) return;
    showGoogleResult(result);
    params.delete("google");
    history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}`);
    void qc.invalidateQueries();
  }, [qc]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "가져오지 못했어요");
    } finally {
      setBusy(false);
      // 성공·실패 모두 서버가 google_synced_at / google_error 를 바꾸므로 다시 읽는다
      void qc.invalidateQueries({ queryKey: ["settings"] });
    }
  };

  // 데스크톱 앱이면 기본 브라우저가 열린다. 거기서 끝내면 앱이 다시 앞으로 오고 이 화면으로 돌아온다
  const startConnect = async () => {
    if ((await connectGoogle()) === "browser") toast("브라우저에서 Google 연결을 마치면 앱으로 돌아와요");
  };

  const sync = () =>
    run(async () => {
      try {
        const res = await repo.syncGoogle();
        toast.success(`${res.added}개 추가, ${res.updated}개 갱신, ${res.removed}개 정리`);
        await qc.invalidateQueries();
      } catch (err) {
        if (err instanceof RepoError && (err.code === "not_connected" || err.code === "revoked" || err.code === "scope_missing")) return startConnect();
        throw err;
      }
    });

  const disconnect = () =>
    run(async () => {
      await repo.disconnectGoogle();
      toast.success("Google Calendar 연동을 해제했어요. 가져온 일정은 남아 있어요");
      await qc.invalidateQueries({ queryKey: ["settings"] });
      qc.removeQueries({ queryKey: ["google-account"] });
    });

  const logo = <GoogleMark className="size-4" title="Google" />;

  if (!isGoogleCalendarEnabled) {
    // Supabase 를 쓰는데 Google 이 꺼져 있으면 진짜 DB 에 가짜 일정을 넣지 않는다
    if (repo.mode !== "local") return <ProviderRow logo={logo} name="Google Calendar" hint="아직 준비 중이에요. 곧 연동할 수 있게 할게요">{null}</ProviderRow>;
    return (
      <ProviderRow logo={logo} name="Google Calendar" hint="데모 모드라 예시 일정을 넣어 봐요">
        <Button size="sm" variant="outline" onClick={() => void sync()} disabled={busy}>
          {busy && <Spinner decorative />}
          {busy ? "가져오는 중" : "예시 가져오기"}
        </Button>
      </ProviderRow>
    );
  }

  if (!connected) {
    const hint =
      settings.google_error === "revoked"
        ? "Google 쪽에서 권한이 끊겼어요. 다시 연동해 주세요"
        : settings.google_error === "scope_missing"
          ? "캘린더 권한이 빠져 있었어요. 다시 연동할 때 Google 화면에서 캘린더 항목에 체크해 주세요"
          : "연동하면 5분마다 지난 1주 ~ 앞으로 60일을 맞춰요. 달력 위 새로고침으로 바로 가져올 수도 있어요";
    return (
      <ProviderRow logo={logo} name="Google Calendar" status="off" hint={hint}>
        <Button size="sm" onClick={() => void run(startConnect)} disabled={busy}>
          연동하기
        </Button>
      </ProviderRow>
    );
  }

  const synced = settings.google_synced_at ? `마지막으로 맞춘 시각 ${formatTime(settings.google_synced_at)}` : "아직 맞추기 전이에요";
  const hint = settings.google_error === "sync_failed" ? `지난번 가져오기가 실패했어요 · ${synced}` : `5분마다 자동으로 맞춰요 · ${synced}`;
  return (
    <ProviderRow logo={logo} name="Google Calendar" status="on" account={account} hint={hint}>
      <Button size="sm" variant="outline" onClick={() => void sync()} disabled={busy}>
        {busy && <Spinner decorative />}
        {busy ? "가져오는 중" : "지금 가져오기"}
      </Button>
      <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => void disconnect()} disabled={busy}>
        연동 해제
      </Button>
    </ProviderRow>
  );
}

/** 나리 하늘에 지금 날씨를 보여 줄지. 켤 때 위치 권한을 묻고, 거절하면 꺼진 채로 둔다 */
function WeatherRow() {
  const on = useWeatherOn();
  const [asking, setAsking] = useState(false);
  const toggle = async (next: boolean) => {
    if (!next) return setWeatherOn(false);
    setAsking(true);
    const pos = await roughPosition();
    setAsking(false);
    if (!pos) return toast.error("위치 권한이 없어서 날씨를 켜지 못했어요");
    setWeatherOn(true);
  };
  return (
    <Row label="날씨 보여 주기" hint="켜면 대략의 위치(약 10km 단위)로 Open-Meteo 에서 지금 날씨를 받아 나리 하늘에 보여 줘요. 위치는 저장하지 않아요">
      <Switch checked={on} disabled={asking} onCheckedChange={(v) => void toggle(v)} aria-label="날씨 보여 주기" />
    </Row>
  );
}
