"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { CreateItemInput, SettingsInput, UpdateItemInput } from "@shared/schemas.ts";
import type { Message, StoredToolCall } from "@shared/types.ts";
import { applyToolCall } from "../chat/apply";
import { warnGoogleCopy } from "../gcal/copy-warning";
import { useRepo } from "./provider";
import type { ChatResponse, Snapshot } from "./repository";
import { selectLists, selectToday } from "./selectors";

export const qk = {
  snapshot: ["snapshot"] as const,
  /** ["messages"] 로 무효화하면 모든 대화의 메시지가 다시 읽힌다 */
  messages: ["messages"] as const,
  sessionMessages: (sessionId: string | null) => ["messages", sessionId ?? "new"] as const,
  sessions: ["chat-sessions"] as const,
  settings: ["settings"] as const,
};

const EMPTY: Snapshot = { items: [], habitRules: [], checkins: [], reminders: [], userId: null, members: [], locks: [] };

/**
 * 화면 시계 (현재 시각 선, 다음 일정 계산용). 시각은 기기 시계를 KST(Asia/Seoul)로 바꿔 쓴다 — 서버와 맞추지 않는다.
 * 1분 이하 간격이면 분이 바뀌는 순간에 맞춰 바꾼다. 창이 숨어 있으면 브라우저·데스크톱 웹뷰가 타이머를 몇 분씩 미루므로,
 * 창이 다시 보이거나 포커스를 받으면 바로 다시 읽는다.
 */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const toNextMinute = 60_000 - (Date.now() % 60_000) + 20;
      timer = setTimeout(tick, intervalMs <= 60_000 ? Math.min(intervalMs, toNextMinute) : intervalMs);
    };
    const tick = () => {
      setNow(new Date());
      schedule();
    };
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(timer);
      tick();
    };
    schedule();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("pageshow", wake);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("pageshow", wake);
    };
  }, [intervalMs]);
  return now;
}

export function useSnapshot() {
  const repo = useRepo();
  const query = useQuery({ queryKey: qk.snapshot, queryFn: () => repo.loadSnapshot() });
  return { ...query, snapshot: query.data ?? EMPTY };
}

export function useTodayView(now: Date) {
  const { snapshot, isLoading, error } = useSnapshot();
  // 분 단위로만 다시 계산한다
  const minute = Math.floor(now.getTime() / 60000);
  const view = useMemo(() => selectToday(snapshot, new Date(minute * 60000)), [snapshot, minute]);
  return { view, isLoading, error, snapshot };
}

export function useListsView(now: Date) {
  const { snapshot, isLoading, error } = useSnapshot();
  const minute = Math.floor(now.getTime() / 60000);
  const view = useMemo(() => selectLists(snapshot, new Date(minute * 60000)), [snapshot, minute]);
  return { view, isLoading, error, snapshot };
}

/** 스냅샷을 먼저 고쳐 바로 보이게 하고, 실패하면 되돌린다 */
function useOptimistic<TVars>(mutate: (vars: TVars) => Promise<unknown>, patch: (s: Snapshot, vars: TVars) => Snapshot) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: mutate,
    onMutate: async (vars: TVars) => {
      await qc.cancelQueries({ queryKey: qk.snapshot });
      const prev = qc.getQueryData<Snapshot>(qk.snapshot);
      if (prev) qc.setQueryData(qk.snapshot, patch(prev, vars));
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.snapshot, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.snapshot }),
  });
}

export function useToggleHabit() {
  const repo = useRepo();
  return useOptimistic(
    ({ itemId, date, done }: { itemId: string; date: string; done: boolean }) => repo.setCheckin(itemId, date, done),
    (s, { itemId, date, done }) => ({
      ...s,
      checkins: done
        ? [...s.checkins, { item_id: itemId, user_id: "", date, done_at: new Date().toISOString() }]
        : s.checkins.filter((c) => !(c.item_id === itemId && c.date === date)),
    }),
  );
}

export function useToggleTask() {
  const repo = useRepo();
  return useOptimistic(
    ({ id, done }: { id: string; done: boolean }) => repo.setTaskDone(id, done),
    (s, { id, done }) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, done_at: done ? new Date().toISOString() : null } : i)) }),
  );
}

export function useDismissReminder() {
  const repo = useRepo();
  return useOptimistic(
    (id: string) => repo.dismissReminder(id),
    (s, id) => ({ ...s, reminders: s.reminders.map((r) => (r.id === id ? { ...r, status: "dismissed" as const } : r)) }),
  );
}

export function useDeleteItem() {
  const repo = useRepo();
  return useOptimistic(
    (id: string) => repo.deleteItem(id),
    (s, id) => ({ ...s, items: s.items.filter((i) => i.id !== id), reminders: s.reminders.filter((r) => r.item_id !== id) }),
  );
}

export function useCreateItem() {
  const repo = useRepo();
  const qc = useQueryClient();
  return useMutation({
    // Google 에만 못 넣었으면 경고만 띄우고 나날에 저장한 항목으로 성공 처리한다 (다시 누르면 나날에 두 개가 생긴다)
    mutationFn: async ({ input, source = "manual", google }: { input: CreateItemInput; source?: "manual" | "chat"; google?: boolean }) => {
      try {
        return await repo.createItem(input, source, { google });
      } catch (err) {
        if (warnGoogleCopy(err)) return err.item;
        throw err;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.snapshot }),
  });
}

export function useUpdateItem() {
  const repo = useRepo();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateItemInput & { expectedVersion?: number }) => {
      const { expectedVersion, ...rest } = input;
      return repo.updateItem(rest, { expectedVersion });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.snapshot }),
  });
}

export function useChatSessions() {
  const repo = useRepo();
  return useQuery({ queryKey: qk.sessions, queryFn: () => repo.listSessions() });
}

/** 그 대화의 메시지. 새 대화(null)는 아직 메시지가 없다 (보내는 동안 낙관적 메시지만 잠깐 보인다) */
export function useMessages(sessionId: string | null) {
  const repo = useRepo();
  return useQuery({ queryKey: qk.sessionMessages(sessionId), queryFn: () => (sessionId ? repo.listMessages(sessionId, 60) : Promise.resolve<Message[]>([])) });
}

/** 메시지 보내기. 새 대화로 보냈으면 응답의 sessionId 가 새 대화다 (부르는 쪽이 그 대화로 옮긴다) */
export function useSendChat(sessionId: string | null) {
  const repo = useRepo();
  const qc = useQueryClient();
  const key = qk.sessionMessages(sessionId);
  return useMutation({
    mutationFn: async (message: string): Promise<ChatResponse> => {
      const snapshot = qc.getQueryData<Snapshot>(qk.snapshot) ?? (await repo.loadSnapshot());
      return repo.sendChat(message, snapshot, sessionId);
    },
    onMutate: async (message: string) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<Message[]>(key) ?? [];
      const pending: Message = { id: `pending-${Date.now()}`, user_id: "", session_id: sessionId, role: "user", content: message, tool_calls: null, created_at: new Date().toISOString() };
      qc.setQueryData<Message[]>(key, [...prev, pending]);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSuccess: (res) => {
      // 새 대화였으면 보낸 메시지를 그 대화 쪽으로 옮겨 두고, 새 대화 칸은 비운다 (화면이 옮겨 가는 동안 깜빡이지 않게)
      if (!sessionId && res.sessionId) {
        qc.setQueryData(qk.sessionMessages(res.sessionId), qc.getQueryData<Message[]>(key) ?? []);
        qc.setQueryData<Message[]>(key, []);
      }
    },
    onSettled: (res) => {
      void qc.invalidateQueries({ queryKey: qk.sessionMessages(res?.sessionId ?? sessionId) });
      void qc.invalidateQueries({ queryKey: qk.sessions });
    },
  });
}

export function useRenameSession() {
  const repo = useRepo();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => repo.renameSession(id, title),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.sessions }),
  });
}

export function useDeleteSession() {
  const repo = useRepo();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteSession(id),
    onSuccess: (_r, id) => qc.removeQueries({ queryKey: qk.sessionMessages(id) }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.sessions }),
  });
}

/** 제안 카드 확정/취소 */
export function useResolveProposal() {
  const repo = useRepo();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      messageId,
      call,
      accept,
      input,
      markApplied,
    }: {
      messageId: string;
      call: StoredToolCall;
      accept: boolean;
      input?: unknown;
      /** 폼에서 이미 저장한 경우: 다시 적용하지 않고 상태만 "확정됨"으로 */
      markApplied?: boolean;
    }) => {
      if (markApplied) return repo.setToolCallStatus(messageId, call.id, "applied");
      if (accept) {
        const snapshot = qc.getQueryData<Snapshot>(qk.snapshot) ?? (await repo.loadSnapshot());
        await applyToolCall(repo, { name: call.name, input: input ?? call.input }, snapshot).catch((err: unknown) => {
          if (!warnGoogleCopy(err)) throw err;
        });
      }
      await repo.setToolCallStatus(messageId, call.id, accept ? "applied" : "dismissed");
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.messages });
      void qc.invalidateQueries({ queryKey: qk.snapshot });
    },
  });
}

export function useSettings() {
  const repo = useRepo();
  return useQuery({ queryKey: qk.settings, queryFn: () => repo.getSettings() });
}

export function useSaveSettings() {
  const repo = useRepo();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SettingsInput) => repo.saveSettings(input),
    onSuccess: (data) => qc.setQueryData(qk.settings, data),
  });
}
