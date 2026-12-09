"use client";
// 공유 일정 화면 (/shared/[id]). 여러 날도 되는 종일 일정 아래 세부 일정을 날짜별로 보고, 멤버끼리 같이 고친다.
// - 같이 보는 사람: Realtime Presence {user_id, 이름, editing_event_id}
// - 고치기: 잠금(event_locks, 30초·10초마다 연장)을 얻은 사람만. 다른 사람이 잡은 항목은 버튼을 막고 이유를 보여 준다
// - 저장: 연 버전과 같을 때만 (item-editor-dialog). 잠금이 새도 덮어쓰기는 여기서 막는다
// - 세부 일정 바뀜은 snapshot 구독(items·event_locks·event_members)으로 바로 반영된다
// - 같이 보는 사람의 마우스와 닉네임: 같은 채널의 Broadcast (trip-cursors.tsx)
// - 게스트(닉네임으로 들어온 사람)는 AI 부탁과 나가기를 안 보인다 (Claude 키가 없고, 나가면 돌아올 곳이 없다)
import { PageSpinner, Spinner } from "@/components/ui/spinner";
import { Check, LogOut, Pencil, Plus, Share2, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { ChatTurnResult } from "@shared/chat-core.ts";
import { createItemInput, type CreateItemInput } from "@shared/schemas.ts";
import { formatKoDate, formatTime, toDateKey } from "@shared/time.ts";
import type { Item, StoredToolCall } from "@shared/types.ts";
import { NeedsCheck } from "@/components/chat/proposal-card";
import { PageHeader } from "@/components/common/page-header";
import { SharedMark } from "@/components/common/shared-mark";
import { ItemEditorDialog, whenLabel, type EditorSeed, type TripEditContext } from "@/components/items/item-editor-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSnapshot } from "@/lib/data/hooks";
import { useRepo } from "@/lib/data/provider";
import type { TripChannel, TripCursor, TripPresence } from "@/lib/data/repository";
import { useBrowserSession } from "@/hooks/use-browser-session";
import { eventDays } from "@/lib/data/selectors";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { ShareDialog } from "./share-dialog";
import { TripCursors, useCursorSender } from "./trip-cursors";

const LOCK_RENEW_MS = 10_000;

/** "테드가", "민수가", "은정이" — 받침이 있으면 "이" */
export function subjectOf(name: string): string {
  const last = name.trim().at(-1);
  if (!last) return "누군가가";
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return `${name}가`;
  return `${name}${code % 28 ? "이" : "가"}`;
}

export function SharedEventScreen() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const repo = useRepo();
  const qc = useQueryClient();
  const { snapshot, isLoading, isFetching } = useSnapshot();
  const me = snapshot.userId;
  const guest = useBrowserSession()?.guest === true;

  const trip = snapshot.items.find((i) => i.id === id && !i.parent_id && i.kind === "event") ?? null;
  const members = snapshot.members.filter((m) => m.event_id === id);
  const myMember = members.find((m) => m.user_id === me);
  const isOwner = Boolean(trip && me && trip.user_id === me);
  const role = isOwner ? "owner" : (myMember?.role ?? null);
  const canEdit = role === "owner" || role === "editor";
  const myName = myMember?.display_name || "나";

  const children = useMemo(
    () => snapshot.items.filter((i) => i.parent_id === id && i.starts_at).sort((a, b) => a.starts_at!.localeCompare(b.starts_at!)),
    [snapshot.items, id],
  );
  const days = useMemo(() => (trip ? eventDays(trip) : []), [trip]);

  // 만료된 잠금은 없는 것으로 친다 (5초마다 다시 본다)
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 5_000);
    return () => clearInterval(t);
  }, []);
  const lockOf = useCallback(
    (itemId: string) => snapshot.locks.find((l) => l.event_id === itemId && new Date(l.expires_at).getTime() > clock) ?? null,
    [snapshot.locks, clock],
  );

  // ── Presence ──
  const hasTrip = Boolean(trip);
  const [people, setPeople] = useState<TripPresence[]>([]);
  const [cursors, setCursors] = useState<Record<string, TripCursor>>({});
  const channelRef = useRef<TripChannel | null>(null);
  useEffect(() => {
    if (!hasTrip || !me) return;
    const onCursor = (c: TripCursor) => setCursors((prev) => ({ ...prev, [c.user_id]: c }));
    const ch = repo.openTripChannel(id, { userId: me, name: myName }, setPeople, onCursor);
    channelRef.current = ch;
    return () => {
      ch.close();
      channelRef.current = null;
    };
    // 처음 공유하면 그때 멤버 이름이 생기므로 이름이 바뀌면 다시 연다
  }, [repo, id, me, hasTrip, myName]);

  // 화면을 떠난 사람의 마우스는 지운다
  const visibleCursors = useMemo(() => {
    const here = new Set(people.map((p) => p.user_id));
    return Object.values(cursors).filter((c) => here.has(c.user_id));
  }, [cursors, people]);
  const bodyRef = useRef<HTMLDivElement>(null);
  useCursorSender(bodyRef, channelRef, hasTrip && !isLoading);

  // ── 세부 일정 편집 (잠금) ──
  const [editing, setEditing] = useState<{ item: Item | null; seed?: EditorSeed } | null>(null);
  const [editingParent, setEditingParent] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const renewRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lockedIdRef = useRef<string | null>(null);

  const releaseCurrent = useCallback(() => {
    if (renewRef.current) clearInterval(renewRef.current);
    renewRef.current = null;
    const held = lockedIdRef.current;
    lockedIdRef.current = null;
    channelRef.current?.setEditing(null);
    if (held) void repo.releaseLock(held).finally(() => void qc.invalidateQueries({ queryKey: ["snapshot"] }));
  }, [repo, qc]);

  const openChild = useCallback(
    async (item: Item) => {
      if (!canEdit) return setEditing({ item });
      try {
        const lock = await repo.acquireLock(item.id);
        if (lock.user_id !== me) {
          toast(`${subjectOf(lock.display_name || "다른 멤버")} 수정 중이에요`, { description: "잠시 뒤 다시 열어 주세요" });
          void qc.invalidateQueries({ queryKey: ["snapshot"] });
          return;
        }
        lockedIdRef.current = item.id;
        channelRef.current?.setEditing(item.id);
        // 편집 중에는 10초마다 연장 (만료는 30초). 창이 그냥 꺼지면 30초 뒤 풀린다
        renewRef.current = setInterval(() => {
          void repo.acquireLock(item.id).then((l) => {
            if (l.user_id !== me) toast.error(`${subjectOf(l.display_name || "다른 멤버")} 먼저 고치기 시작했어요. 저장하면 버전을 확인해요`);
          });
        }, LOCK_RENEW_MS);
        setEditing({ item });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "편집을 시작하지 못했어요");
      }
    },
    [canEdit, repo, me, qc],
  );

  // 창을 닫거나 다른 화면으로 가면 잠금을 푼다
  useEffect(() => {
    const onHide = () => releaseCurrent();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      releaseCurrent();
    };
  }, [releaseCurrent]);

  // ?item= 으로 들어오면 그 세부 일정을 연다 (달력에서 누른 경우)
  const openedFromQuery = useRef(false);
  useEffect(() => {
    const target = search.get("item");
    if (!target || openedFromQuery.current || isLoading) return;
    const item = children.find((c) => c.id === target);
    if (!item) return;
    // 잠금을 얻는 비동기 작업이라 렌더가 끝난 뒤에 연다 (그사이 다시 그려져 취소되면 다음 번에 연다)
    const t = setTimeout(() => {
      openedFromQuery.current = true;
      void openChild(item);
    }, 0);
    return () => clearTimeout(t);
  }, [search, children, isLoading, openChild]);

  // ── AI ──
  const [prompt, setPrompt] = useState("");
  const [ai, setAi] = useState<ChatTurnResult | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [handled, setHandled] = useState<Record<string, "applied" | "dismissed">>({});
  const askAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || !trip) return;
    setAiBusy(true);
    try {
      setAi(await repo.sendTripChat(trip.id, text));
      setHandled({});
      setPrompt("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI 응답을 못 받았어요");
    } finally {
      setAiBusy(false);
    }
  };

  if (isLoading) return <PageSpinner label="공유 일정을 불러오는 중이에요" />;
  // 막 참가했으면 목록을 다시 받는 중일 수 있다. 다 받을 때까지는 "볼 수 없어요"를 띄우지 않는다
  if (!trip && isFetching) return <PageSpinner label="공유 일정을 불러오는 중이에요" />;
  if (!trip) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
        <PageHeader title="공유 일정" />
        <p className="px-5 text-sm text-muted-foreground md:px-8">이 공유 일정을 볼 수 없어요. 링크가 바뀌었거나 멤버에서 빠졌을 수 있어요.</p>
        <Link href="/calendar" className="mx-5 mt-4 self-start text-sm font-medium underline underline-offset-4 md:mx-8">
          캘린더로 가기
        </Link>
      </div>
    );
  }

  const shared = members.length > 1 || !isOwner;
  const tripCtx = (readOnly: boolean): TripEditContext => ({
    startKey: days[0],
    endKey: days.at(-1)!,
    readOnlyReason: readOnly ? "보기만 할 수 있어요. 고치려면 만든 사람에게 편집 권한을 부탁해 주세요" : undefined,
  });
  const proposals = (ai?.toolCalls ?? []).filter((c) => c.name === "create_item");

  return (
    <div ref={bodyRef} className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <TripCursors cursors={visibleCursors} />
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {shared && <SharedMark className="size-5 text-event" />}
            <span className="min-w-0 break-words">{trip.title}</span>
          </span>
        }
        subtitle={
          <span className="tabular">
            {whenLabel(trip)} · {days.length}일{members.length > 1 ? ` · 멤버 ${members.length}명` : ""}
          </span>
        }
        actions={
          isOwner ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setEditingParent(true)}>
                <Pencil /> 고치기
              </Button>
              <Button size="sm" onClick={() => setShareOpen(true)}>
                <Share2 /> 공유
              </Button>
            </>
          ) : guest ? null : (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await repo.leaveTrip(trip.id);
                toast("공유 일정에서 나왔어요");
                void qc.invalidateQueries({ queryKey: ["snapshot"] });
                router.push("/calendar");
              }}
            >
              <LogOut /> 나가기
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-8 px-5 pb-10 md:px-8">
        {/* 같이 보는 사람 */}
        {shared && (
          <p className="-mt-2 text-xs text-muted-foreground">
            {people.length ? `지금 같이 보는 사람: ${people.map((p) => p.name || "멤버").join(", ")}` : "지금은 혼자 보고 있어요"}
            {role === "viewer" && " · 나는 보기만 할 수 있어요"}
          </p>
        )}

        {/* AI */}
        {canEdit && !guest && (
          <section aria-label="AI에게 세부 일정 부탁하기" className="rounded-xl border border-dashed p-4">
            <form onSubmit={askAi} className="flex items-center gap-2">
              <Sparkles className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <Input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={500}
                placeholder="둘째 날 동쪽 코스로 짜 줘"
                aria-label="AI에게 부탁할 내용"
                className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
              />
              <Button type="submit" size="sm" disabled={aiBusy || !prompt.trim()}>
                {aiBusy ? <Spinner label="AI 답을 기다리는 중" /> : "부탁하기"}
              </Button>
            </form>
            <p className="mt-1 text-xs text-muted-foreground">AI는 카드로 제안만 해요. 누른 사람이 저장하고, 내 Claude 키로 불러요.</p>
            {ai && (
              <div className="mt-3 flex flex-col gap-2">
                <p className="text-sm whitespace-pre-wrap">{ai.reply}</p>
                {proposals.map((call) => (
                  <TripProposal
                    key={call.id}
                    call={call}
                    status={handled[call.id]}
                    onEdit={(input) => setEditing({ item: null, seed: { input, parentId: trip.id } })}
                    onDone={(st) => setHandled((h) => ({ ...h, [call.id]: st }))}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* 날짜별 세부 일정 */}
        {days.map((day) => {
          const list = children.filter((c) => toDateKey(new Date(c.starts_at!)) === day);
          return (
            <section key={day} aria-label={formatKoDate(day)}>
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-muted-foreground tabular">
                  {formatKoDate(day)} {list.length > 0 && <span className="ml-1 font-normal">{list.length}</span>}
                </h2>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setEditing({ item: null, seed: { kind: "event", dateKey: day, time: "10:00", parentId: trip.id } })}
                    className="flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <Plus className="size-3.5" /> 추가
                  </button>
                )}
              </div>
              <ul className="flex flex-col">
                {list.length === 0 && <li className="py-2 text-sm text-muted-foreground">아직 세부 일정이 없어요</li>}
                {list.map((c) => {
                  const lock = lockOf(c.id);
                  const lockedByOther = lock && lock.user_id !== me ? lock.display_name || "다른 멤버" : null;
                  const presenceEditor = people.find((p) => p.editing_event_id === c.id)?.name;
                  const busyBy = lockedByOther ?? presenceEditor ?? null;
                  return (
                    <li key={c.id} className="flex min-h-12 items-center gap-3 border-b border-border/60 last:border-b-0">
                      <span className="w-[5.5rem] shrink-0 text-xs text-muted-foreground tabular">
                        {formatTime(c.starts_at!)}
                        {c.ends_at && ` – ${formatTime(c.ends_at)}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => void openChild(c)}
                        disabled={Boolean(lockedByOther)}
                        title={lockedByOther ? `${subjectOf(lockedByOther)} 수정 중이에요` : undefined}
                        className="flex min-w-0 flex-1 flex-col py-2.5 text-left disabled:cursor-not-allowed"
                      >
                        <span className="truncate text-[15px]">{c.title}</span>
                        {c.notes && <span className="truncate text-xs text-muted-foreground">{c.notes}</span>}
                      </button>
                      {busyBy && (
                        <span className="flex shrink-0 items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground" role="status">
                          <Pencil className="size-3" /> {subjectOf(busyBy)} 수정 중이에요
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <ItemEditorDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (open) return;
          setEditing(null);
          releaseCurrent();
        }}
        item={editing?.item ?? null}
        seed={editing?.seed}
        trip={tripCtx(!canEdit)}
        onSaved={() => {
          const call = proposals.find((p) => editing?.seed?.input && p.input === editing.seed.input);
          if (call) setHandled((h) => ({ ...h, [call.id]: "applied" }));
        }}
      />
      {isOwner && <ItemEditorDialog open={editingParent} onOpenChange={setEditingParent} item={trip} trip={undefined} />}
      {isOwner && <ShareDialog open={shareOpen} onOpenChange={setShareOpen} trip={trip} members={members} />}
    </div>
  );
}

function TripProposal({
  call,
  status,
  onEdit,
  onDone,
}: {
  call: StoredToolCall;
  status?: "applied" | "dismissed";
  onEdit: (input: CreateItemInput) => void;
  onDone: (status: "applied" | "dismissed") => void;
}) {
  const repo = useRepo();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const parsed = createItemInput.safeParse(call.input);
  if (!parsed.success) return null;
  const input = parsed.data;
  const start = input.starts_at ? new Date(input.starts_at) : null;
  const accept = async () => {
    setBusy(true);
    try {
      const { needs_check: _n, ...rest } = input;
      await repo.createItem(rest, "chat");
      void qc.invalidateQueries({ queryKey: ["snapshot"] });
      onDone("applied");
      toast.success("저장했어요");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "저장하지 못했어요");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cn("w-full max-w-sm rounded-xl border bg-card p-3 shadow-xs", status && "opacity-70")}>
      <p className="text-[15px] font-medium">{input.title}</p>
      {start && (
        <p className="text-sm text-muted-foreground tabular">
          {formatKoDate(toDateKey(start))} {formatTime(input.starts_at!)}
          {input.ends_at && ` – ${formatTime(input.ends_at)}`}
        </p>
      )}
      {input.needs_check ? <NeedsCheck notes={input.notes} /> : input.notes && <p className="mt-1 text-xs text-muted-foreground">{input.notes}</p>}
      <div className="mt-3 flex items-center gap-2">
        {status === "applied" ? (
          <span className="flex items-center gap-1 text-sm text-habit">
            <Check className="size-4" /> 저장됨
          </span>
        ) : status === "dismissed" ? (
          <span className="text-sm text-muted-foreground">취소함</span>
        ) : (
          <>
            <Button size="sm" onClick={() => void accept()} disabled={busy}>
              <Check /> 만들기
            </Button>
            <Button size="sm" variant="outline" onClick={() => onEdit(input)}>
              <Pencil /> 고치기
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onDone("dismissed")} aria-label="제안 취소">
              <X />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
