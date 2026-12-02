import { describe, expect, it } from "vitest";
import { zonedToUtc } from "@shared/time.ts";
import type { Item } from "@shared/types.ts";
import { applyToolCall } from "@/lib/chat/apply";
import { LocalRepository } from "@/lib/data/local-repo";
import { layoutDay, selectEvents, selectToday } from "@/lib/data/selectors";
import { mapGoogleEvent, planImport } from "@shared/gcal.ts";
import { FakeCalendarSource } from "@/lib/gcal/fake";
import { normalizeTime } from "@/components/common/time-field";
import { convertKind } from "@/components/chat/proposal-card";

// 2026-12-01 (화) 10:00 KST
const NOW = new Date("2026-12-01T01:00:00Z");
const at = (key: string, time: string) => zonedToUtc(key, time).toISOString();

function event(id: string, start: string, end: string): Item {
  return {
    id,
    user_id: "u",
    kind: "event",
    title: id,
    notes: null,
    starts_at: start,
    ends_at: end,
    due_at: null,
    all_day: false,
    timezone: "Asia/Seoul",
    source: "manual",
    external_id: null,
    done_at: null,
    created_at: NOW.toISOString(),
  };
}

describe("LocalRepository (데모 저장소)", () => {
  it("예시 데이터를 넣고 오늘 화면을 만든다", async () => {
    const repo = new LocalRepository(() => NOW);
    const snap = await repo.loadSnapshot();
    const view = selectToday(snap, NOW);
    expect(view.habits.map((h) => h.item.title)).toEqual(["오메가3·비타민D", "자기 전 스트레칭"]); // 화요일이라 운동(월수금)은 빠진다
    expect(view.habits[0].streak).toBe(6);
    expect(view.tasks.map((t) => t.item.title)).toContain("이번 달 카드값 확인");
    expect(view.tasks.map((t) => t.item.title)).not.toContain("분기 보고서 초안"); // 금요일 마감은 오늘 화면에 안 나온다
    expect(view.nextEvent?.title).toBe("팀 주간 회의");
    expect(view.aiReminders).toHaveLength(1);
  });

  it("체크하면 연속 기록이 늘고 그날 남은 알림이 꺼진다", async () => {
    const repo = new LocalRepository(() => NOW);
    await repo.reset(true);
    const snap = await repo.loadSnapshot();
    const vitamin = snap.items.find((i) => i.title === "오메가3·비타민D")!;
    await repo.setCheckin(vitamin.id, "2026-12-01", true);
    const after = await repo.loadSnapshot();
    expect(selectToday(after, NOW).habits[0]).toMatchObject({ done: true, streak: 7 });
  });

  it("항목을 만들면 정해진 시각 알림도 같이 생긴다", async () => {
    const repo = new LocalRepository(() => NOW);
    await repo.reset(false);
    const item = await repo.createItem({ kind: "event", title: "치과", starts_at: "2026-12-02T15:00:00+09:00", remind_before_min: 30 }, "manual");
    const snap = await repo.loadSnapshot();
    const r = snap.reminders.filter((x) => x.item_id === item.id);
    expect(r).toHaveLength(1);
    expect(r[0].fire_at).toBe(at("2026-12-02", "14:30"));
  });

  it("일정을 옮기면 알림도 다시 계산한다", async () => {
    const repo = new LocalRepository(() => NOW);
    await repo.reset(false);
    const item = await repo.createItem({ kind: "event", title: "회의", starts_at: "2026-12-02T15:00:00+09:00" }, "manual");
    await repo.updateItem({ id: item.id, starts_at: "2026-12-03T09:00:00+09:00", ends_at: "2026-12-03T10:00:00+09:00" });
    const snap = await repo.loadSnapshot();
    const pending = snap.reminders.filter((x) => x.item_id === item.id && x.status === "pending");
    expect(pending.map((p) => p.fire_at)).toEqual([at("2026-12-03", "08:50")]);
  });

  it("채팅 제안을 적용한다 (습관 체크)", async () => {
    const repo = new LocalRepository(() => NOW);
    await repo.reset(true);
    const snap = await repo.loadSnapshot();
    // 습관 이름은 "오메가3·비타민D" 지만 "영양제"라고 해도 그 습관으로 잇는다
    const res2 = await repo.sendChat("영양제 먹었어", snap);
    expect(res2.engine).toBe("mock");
    const call = res2.toolCalls[0];
    expect(call.name).toBe("complete_item");
    await applyToolCall(repo, call, snap);
    await repo.setToolCallStatus(res2.messageId!, call.id, "applied");
    const after = await repo.loadSnapshot();
    expect(selectToday(after, new Date()).habits.length).toBeGreaterThan(0);
    const messages = await repo.listMessages();
    expect(messages.at(-1)?.tool_calls?.[0].status).toBe("applied");
  });

  it("외부 캘린더를 가져오고 다시 가져와도 중복되지 않는다", async () => {
    const repo = new LocalRepository(() => NOW);
    await repo.reset(false);
    const source = new FakeCalendarSource(() => NOW);
    const from = new Date("2026-11-24T00:00:00Z");
    const to = new Date("2027-01-31T00:00:00Z");
    const first = await repo.importExternalEvents(await source.listEvents(from, to), from, to);
    expect(first).toEqual({ added: 4, updated: 0, removed: 0 });
    const second = await repo.importExternalEvents(await source.listEvents(from, to), from, to);
    expect(second).toEqual({ added: 0, updated: 0, removed: 0 });
    const third = await repo.importExternalEvents([], from, to);
    expect(third.removed).toBe(4);
  });
});

describe("selectors", () => {
  it("겹치는 일정은 열을 나눈다", () => {
    const a = event("a", at("2026-12-01", "10:00"), at("2026-12-01", "11:00"));
    const b = event("b", at("2026-12-01", "10:30"), at("2026-12-01", "11:30"));
    const c = event("c", at("2026-12-01", "13:00"), at("2026-12-01", "14:00"));
    const out = layoutDay([a, b, c], "2026-12-01");
    expect(out.map((p) => [p.item.id, p.column, p.columns])).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
      ["c", 0, 1],
    ]);
    expect(out[0].startMin).toBe(600);
  });
  it("기간 안의 일정만 고른다", () => {
    const a = event("a", at("2026-12-01", "10:00"), at("2026-12-01", "11:00"));
    const b = event("b", at("2026-12-09", "10:00"), at("2026-12-09", "11:00"));
    const snap = { items: [a, b], habitRules: [], checkins: [], reminders: [] };
    expect(selectEvents(snap, new Date(at("2026-11-30", "00:00")), new Date(at("2026-12-07", "00:00"))).map((e) => e.id)).toEqual(["a"]);
  });
});

describe("Google Calendar 매핑", () => {
  it("시각 있는 일정", () => {
    const e = mapGoogleEvent({ id: "g1", summary: "회의", start: { dateTime: "2026-12-02T15:00:00+09:00" }, end: { dateTime: "2026-12-02T16:00:00+09:00" } });
    expect(e).toMatchObject({ id: "g1", title: "회의", startsAt: "2026-12-02T06:00:00.000Z", allDay: false });
  });
  it("종일 일정의 끝은 그날 안으로", () => {
    const e = mapGoogleEvent({ id: "g2", summary: "생일", start: { date: "2026-12-05" }, end: { date: "2026-12-06" } });
    expect(e).toMatchObject({ allDay: true, startsAt: at("2026-12-05", "00:00"), endsAt: at("2026-12-05", "23:59") });
  });
  it("취소된 일정은 버린다", () => {
    expect(mapGoogleEvent({ id: "g3", status: "cancelled", start: { dateTime: "2026-12-02T15:00:00+09:00" } })).toBeNull();
  });
  it("바뀐 일정만 갱신 대상", () => {
    const existing = { ...event("x", "2026-12-02T06:00:00.000Z", "2026-12-02T07:00:00.000Z"), source: "gcal" as const, external_id: "g1", title: "회의" };
    const plan = planImport([existing], [{ id: "g1", title: "회의(변경)", startsAt: existing.starts_at!, endsAt: existing.ends_at, allDay: false, notes: null }], NOW, new Date("2026-12-31T00:00:00Z"));
    expect(plan.toUpdate).toHaveLength(1);
    expect(plan.toAdd).toHaveLength(0);
  });
  it("DB 시각 형식(+00:00)과 Google 변환값(.000Z)이 같은 시각이면 바뀐 게 아니다", () => {
    // PostgREST 는 timestamptz 를 "2026-12-02T06:00:00+00:00" 으로 돌려준다
    const existing = { ...event("x", "2026-12-02T06:00:00+00:00", "2026-12-02T07:00:00+00:00"), source: "gcal" as const, external_id: "g1", title: "회의" };
    const g = mapGoogleEvent({ id: "g1", summary: "회의", start: { dateTime: "2026-12-02T15:00:00+09:00" }, end: { dateTime: "2026-12-02T16:00:00+09:00" } })!;
    const plan = planImport([existing], [g], NOW, new Date("2026-12-31T00:00:00Z"));
    expect(plan).toEqual({ toAdd: [], toUpdate: [], toRemove: [] });
  });
  it("원본에서 지워진 일정은 기간 안에서만 정리한다", () => {
    const inRange = { ...event("a", at("2026-12-03", "10:00"), at("2026-12-03", "11:00")), source: "gcal" as const, external_id: "ga" };
    const outOfRange = { ...event("b", at("2027-02-20", "10:00"), at("2027-02-20", "11:00")), source: "gcal" as const, external_id: "gb" };
    const manual = event("c", at("2026-12-03", "10:00"), at("2026-12-03", "11:00"));
    const plan = planImport([inRange, outOfRange, manual], [], NOW, new Date("2026-12-31T00:00:00Z"));
    expect(plan.toRemove.map((i) => i.id)).toEqual(["a"]);
  });
});

describe("입력 도우미", () => {
  it("시각을 느슨하게 받는다", () => {
    expect(normalizeTime("9")).toBe("09:00");
    expect(normalizeTime("930")).toBe("09:30");
    expect(normalizeTime("15:5")).toBe("15:05");
    expect(normalizeTime("14시")).toBe("14:00");
    expect(normalizeTime("25:00")).toBeNull();
    expect(normalizeTime("abc")).toBeNull();
  });
  it("제안 카드에서 종류를 바꾸면 시간을 옮겨 준다", () => {
    const ev = { kind: "event" as const, title: "운동", starts_at: "2026-12-02T19:00:00+09:00" };
    expect(convertKind(ev, "habit", NOW)).toMatchObject({ kind: "habit", times: ["19:00"], rrule: "FREQ=DAILY" });
    expect(convertKind(ev, "task", NOW)).toMatchObject({ kind: "task", due_at: ev.starts_at });
    const task = { kind: "task" as const, title: "보고서" };
    expect(convertKind(task, "event", NOW).starts_at).toBeDefined();
  });
});

describe("keyError", () => {
  it("서버 에러 코드마다 다른 문구를 고른다", async () => {
    const { keyError } = await import("@/lib/data/repository");
    expect(keyError(400, "bad_request").code).toBe("bad_request");
    expect(keyError(400, "invalid_key").message).toContain("만료");
    expect(keyError(502, "verify_failed").code).toBe("verify_failed");
    expect(keyError(401, "unauthorized").code).toBe("unauthorized");
  });

  it("코드를 모르면 상태 코드로 짐작한다", async () => {
    const { keyError } = await import("@/lib/data/repository");
    expect(keyError(400, undefined).code).toBe("invalid_key");
    expect(keyError(500, undefined).code).toBe("save_failed");
    expect(keyError(undefined, undefined).code).toBe("save_failed");
  });
});

describe("Google 일정 보호", () => {
  it("gcal 항목은 앱에서 고칠 수 없다", async () => {
    const { applyUpdate } = await import("@/lib/data/item-ops");
    const g = { ...event("g", at("2026-12-03", "10:00"), at("2026-12-03", "11:00")), source: "gcal" as const, external_id: "g1" };
    expect(() => applyUpdate(g, null, { id: "g", title: "바꿈" }, NOW)).toThrow(/Google/);
    expect(applyUpdate(event("m", at("2026-12-03", "10:00"), at("2026-12-03", "11:00")), null, { id: "m", title: "바꿈" }, NOW).item.title).toBe("바꿈");
  });
});
