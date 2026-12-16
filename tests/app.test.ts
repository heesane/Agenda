import { describe, expect, it } from "vitest";
import { zonedToUtc } from "@shared/time.ts";
import { sessionTitleFrom } from "@shared/schemas.ts";
import type { Item } from "@shared/types.ts";
import { applyToolCall } from "@/lib/chat/apply";
import { LocalRepository } from "@/lib/data/local-repo";
import { eventDays, isSharedItem, layoutDay, selectEvents, selectLists, selectToday } from "@/lib/data/selectors";
import { VersionConflictError } from "@/lib/data/repository";
import { subjectOf } from "@/components/shared-events/shared-event-screen";
import { eventDiffers, fetchGoogleEvents, GoogleAuthError, googleEventIdForItem, googleInsertBody, googlePatchBody, GoogleScopeError, googleDayUrl, isRecurringInstanceId, mapGoogleEvent, planImport } from "@shared/gcal.ts";
import { FakeCalendarSource } from "@/lib/gcal/fake";
import { normalizeTime } from "@/components/common/time-field";
import { convertKind } from "@/components/chat/proposal-card";
import { detectOs, formatReleaseDate, formatSize, pickAssets, type Release } from "@/lib/downloads";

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
    external_url: null,
    done_at: null,
    created_at: NOW.toISOString(),
    parent_id: null,
    version: 1,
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

  it("목록 화면은 오늘에 안 나오는 할 일과 습관까지 다 보여 준다", async () => {
    const repo = new LocalRepository(() => NOW);
    const snap = await repo.loadSnapshot();
    const view = selectLists(snap, NOW);
    const allTasks = view.taskGroups.flatMap((g) => g.items.map((i) => i.title));
    expect(allTasks).toContain("분기 보고서 초안"); // 금요일 마감도 목록에는 나온다
    expect(view.taskGroups.find((g) => g.key === "upcoming")?.items.map((i) => i.title)).toContain("분기 보고서 초안");
    expect(view.openCount).toBe(allTasks.length + view.habits.filter((h) => h.dueToday && !h.doneToday).length); // 남은 할 일 + 오늘 안 한 습관
    const workout = view.habits.find((h) => h.item.title.includes("운동"));
    expect(workout).toMatchObject({ dueToday: false, ended: false }); // 화요일이라 쉬는 날
    expect(view.habits).toHaveLength(snap.items.filter((i) => i.kind === "habit").length);
  });

  it("오늘 하는 날인 습관은 할 일 › 오늘 묶음에도 들어간다", async () => {
    const repo = new LocalRepository(() => NOW);
    await repo.reset(true);
    const snap = await repo.loadSnapshot();
    const today = selectLists(snap, NOW).taskGroups.find((g) => g.key === "today")!;
    const todayHabits = selectToday(snap, NOW).habits.map((h) => h.item.title);
    expect(today.habits.map((h) => h.item.title).sort()).toEqual([...todayHabits].sort()); // 화요일: 운동(월수금)은 빠진다
    const water = snap.items.find((i) => i.title === "오메가3·비타민D")!;
    const before = selectLists(snap, NOW).openCount;
    await repo.setCheckin(water.id, "2026-12-01", true);
    const after = selectLists(await repo.loadSnapshot(), NOW);
    expect(after.openCount).toBe(before - 1);
    expect(after.taskGroups.find((g) => g.key === "today")!.habits.find((h) => h.item.id === water.id)?.doneToday).toBe(true);
  });

  it("끝낸 할 일은 마감 묶음에서 빠지고 끝낸 목록으로", async () => {
    const repo = new LocalRepository(() => NOW);
    await repo.reset(true);
    const snap = await repo.loadSnapshot();
    const report = snap.items.find((i) => i.title === "분기 보고서 초안")!;
    await repo.setTaskDone(report.id, true);
    const view = selectLists(await repo.loadSnapshot(), NOW);
    expect(view.taskGroups.flatMap((g) => g.items).map((i) => i.id)).not.toContain(report.id);
    expect(view.doneTasks[0].id).toBe(report.id);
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
    const messages = await repo.listMessages(res2.sessionId!);
    expect(messages.at(-1)?.tool_calls?.[0].status).toBe("applied");
  });

  it("채팅 대화: 새 대화는 첫 메시지로 제목이 붙고, 이어 보내면 같은 대화에 쌓인다", async () => {
    const repo = new LocalRepository(() => NOW);
    await repo.reset(false);
    const snap = await repo.loadSnapshot();
    const first = await repo.sendChat("내일 3시 치과", snap);
    expect(first.sessionId).toBeTruthy();
    await repo.sendChat("그리고 금요일까지 보고서", snap, first.sessionId);
    const other = await repo.sendChat("다른 얘기", snap);
    expect(other.sessionId).not.toBe(first.sessionId);
    const sessions = await repo.listSessions();
    expect(sessions.map((x) => x.title)).toEqual(expect.arrayContaining(["내일 3시 치과", "다른 얘기"]));
    expect(await repo.listMessages(first.sessionId!)).toHaveLength(4);
    expect(await repo.listMessages(other.sessionId!)).toHaveLength(2);
    await repo.renameSession(first.sessionId!, "치과·보고서");
    expect((await repo.listSessions()).find((x) => x.id === first.sessionId)?.title).toBe("치과·보고서");
    await repo.deleteSession(first.sessionId!);
    expect(await repo.listMessages(first.sessionId!)).toHaveLength(0);
    expect((await repo.listSessions()).map((x) => x.id)).toEqual([other.sessionId]);
    await expect(repo.sendChat("이어서", snap, first.sessionId)).rejects.toThrow(/대화/);
  });

  it("대화 제목은 첫 메시지 한 줄을 40자까지", () => {
    expect(sessionTitleFrom("  내일\n 3시   치과  ")).toBe("내일 3시 치과");
    expect(sessionTitleFrom("가".repeat(50))).toBe(`${"가".repeat(40)}…`);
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
    const snap = { items: [a, b], habitRules: [], checkins: [], reminders: [], userId: null, members: [], locks: [] };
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
  it("htmlLink 는 Google Calendar 의 https 주소만 받는다", () => {
    const base = { id: "g4", summary: "회의", start: { dateTime: "2026-12-02T15:00:00+09:00" } };
    expect(mapGoogleEvent({ ...base, htmlLink: "https://www.google.com/calendar/event?eid=abc" })?.url).toBe("https://www.google.com/calendar/event?eid=abc");
    expect(mapGoogleEvent({ ...base, htmlLink: "javascript:alert(1)" })?.url).toBeNull();
    expect(mapGoogleEvent({ ...base, htmlLink: "https://evil.example/calendar" })?.url).toBeNull();
    expect(mapGoogleEvent(base)?.url).toBeNull();
  });
  it("Google 오류를 이유별로 나눈다 (401 끊김 · 403 권한 부족 · 그 밖의 403)", async () => {
    const reply = (status: number, reason: string) => (async () => new Response(JSON.stringify({ error: { errors: [{ reason }] } }), { status })) as typeof fetch;
    const to = new Date("2026-12-31T00:00:00Z");
    await expect(fetchGoogleEvents("t", NOW, to, reply(401, "authError"))).rejects.toBeInstanceOf(GoogleAuthError);
    await expect(fetchGoogleEvents("t", NOW, to, reply(403, "insufficientPermissions"))).rejects.toBeInstanceOf(GoogleScopeError);
    await expect(fetchGoogleEvents("t", NOW, to, reply(403, "ACCESS_TOKEN_SCOPE_INSUFFICIENT"))).rejects.toBeInstanceOf(GoogleScopeError);
    // API 를 안 켰거나 쿼터면 다시 연결해도 안 낫는다 → 토큰을 지우는 쪽으로 보내지 않는다
    const other = fetchGoogleEvents("t", NOW, to, reply(403, "accessNotConfigured"));
    await expect(other).rejects.toThrow("403 accessNotConfigured");
    await expect(fetchGoogleEvents("t", NOW, to, reply(403, "accessNotConfigured"))).rejects.not.toBeInstanceOf(GoogleScopeError);
  });
  it("주소가 아직 없으면 그날 보기로", () => {
    expect(googleDayUrl("2026-12-04")).toBe("https://calendar.google.com/calendar/r/day/2026/12/4");
  });
  it("링크만 새로 생겨도 갱신 대상 (예전 동기화분 채우기)", () => {
    const g = mapGoogleEvent({ id: "g1", summary: "회의", htmlLink: "https://www.google.com/calendar/event?eid=x", start: { dateTime: "2026-12-02T15:00:00+09:00" }, end: { dateTime: "2026-12-02T16:00:00+09:00" } })!;
    const existing = { ...event("x", g.startsAt, g.endsAt!), source: "gcal" as const, external_id: "g1", title: "회의" };
    expect(planImport([existing], [g], NOW, new Date("2026-12-31T00:00:00Z")).toUpdate).toHaveLength(1);
  });
  it("취소된 일정은 버린다", () => {
    expect(mapGoogleEvent({ id: "g3", status: "cancelled", start: { dateTime: "2026-12-02T15:00:00+09:00" } })).toBeNull();
  });
  it("바뀐 일정만 갱신 대상", () => {
    const existing = { ...event("x", "2026-12-02T06:00:00.000Z", "2026-12-02T07:00:00.000Z"), source: "gcal" as const, external_id: "g1", title: "회의" };
    const plan = planImport([existing], [{ id: "g1", title: "회의(변경)", startsAt: existing.starts_at!, endsAt: existing.ends_at, allDay: false, notes: null, url: null }], NOW, new Date("2026-12-31T00:00:00Z"));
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
  it("gcal 항목은 일정으로만 고친다 (종류는 못 바꾼다)", async () => {
    const { applyUpdate } = await import("@/lib/data/item-ops");
    const g = { ...event("g", at("2026-12-03", "10:00"), at("2026-12-03", "11:00")), source: "gcal" as const, external_id: "g1" };
    expect(applyUpdate(g, null, { id: "g", title: "바꿈" }, NOW).item.title).toBe("바꿈");
    expect(() => applyUpdate(g, null, { id: "g", kind: "task" }, NOW)).toThrow(/Google/);
  });
});

describe("주간 뷰 하루 배치 (layoutDay)", () => {
  it("전날 끝난 일정은 다음 날 0시에 쌓이지 않는다", () => {
    const evening = event("a", at("2026-12-02", "21:00"), at("2026-12-02", "21:30"));
    const noEnd = { ...event("b", at("2026-12-02", "12:30"), at("2026-12-02", "12:30")), ends_at: null };
    expect(layoutDay([evening, noEnd], "2026-12-03")).toEqual([]);
    expect(layoutDay([evening, noEnd], "2026-12-02").map((p) => p.item.id).sort()).toEqual(["a", "b"]);
  });
  it("자정을 넘는 일정은 다음 날 0시부터 이어서 보인다", () => {
    const late = event("c", at("2026-12-02", "23:00"), at("2026-12-03", "01:00"));
    expect(layoutDay([late], "2026-12-03")).toMatchObject([{ startMin: 0, endMin: 60 }]);
    expect(layoutDay([late], "2026-12-02")).toMatchObject([{ startMin: 23 * 60, endMin: 1440 }]);
  });
  it("정확히 자정에 끝나는 일정은 다음 날에 안 보이고, 자정에 시작하는 일정은 보인다", () => {
    const untilMidnight = event("d", at("2026-12-02", "23:00"), at("2026-12-03", "00:00"));
    const atMidnight = { ...event("e", at("2026-12-03", "00:00"), at("2026-12-03", "00:00")), ends_at: null };
    expect(layoutDay([untilMidnight, atMidnight], "2026-12-03").map((p) => p.item.id)).toEqual(["e"]);
  });
});

describe("Google 일정 쓰기", () => {
  const base = { id: "g1", etag: '"1"', summary: "회의", start: { dateTime: "2026-12-04T10:00:00+09:00", timeZone: "Asia/Seoul" }, end: { dateTime: "2026-12-04T11:00:00+09:00", timeZone: "Asia/Seoul" } };
  const edit = { title: "회의", notes: null, starts_at: at("2026-12-04", "10:00"), ends_at: at("2026-12-04", "11:00"), all_day: false };

  it("시각을 옮기면 dateTime 으로, 원래 시간대를 지킨다", () => {
    const body = googlePatchBody({ ...base, start: { ...base.start, timeZone: "America/New_York" } }, { ...edit, starts_at: at("2026-12-05", "14:00"), ends_at: at("2026-12-05", "15:30") });
    expect(body.start).toEqual({ dateTime: "2026-12-05T05:00:00.000Z", timeZone: "America/New_York", date: null });
    expect(body.end).toEqual({ dateTime: "2026-12-05T06:30:00.000Z", timeZone: "Asia/Seoul", date: null });
    expect(body.summary).toBe("회의");
    expect("description" in body).toBe(false); // 메모를 안 고쳤으면 설명은 그대로
  });
  it("종일로 바꾸면 end.date 는 다음 날(배타)이고 dateTime 을 비운다", () => {
    const body = googlePatchBody(base, { ...edit, all_day: true, starts_at: at("2026-12-04", "00:00"), ends_at: at("2026-12-06", "23:59") });
    expect(body.start).toEqual({ date: "2026-12-04", dateTime: null, timeZone: null });
    expect(body.end).toEqual({ date: "2026-12-07", dateTime: null, timeZone: null });
  });
  it("끝 시각이 없으면 1시간짜리로 보낸다", () => {
    expect(googlePatchBody(base, { ...edit, ends_at: null }).end).toMatchObject({ dateTime: "2026-12-04T02:00:00.000Z" });
  });
  it("메모의 장소 줄은 떼고 설명만 보낸다", () => {
    const withLoc = { ...base, location: "강남역", description: "자료 챙기기" };
    expect(googlePatchBody(withLoc, { ...edit, notes: "강남역\n자료 두 부 챙기기" }).description).toBe("자료 두 부 챙기기");
    expect(googlePatchBody(withLoc, { ...edit, notes: "강남역\n자료 챙기기" }).description).toBeUndefined();
    expect(googlePatchBody(withLoc, { ...edit, notes: "강남역" }).description).toBe("");
    expect(googlePatchBody(base, { ...edit, notes: "새 메모" }).description).toBe("새 메모");
  });
  it("나날에서 만든 일정: 이벤트 id 는 항목 id 에서 하이픈만 뺀 값(base32hex)이라 다시 보내도 하나만 생긴다", () => {
    const id = "3F2A9C1E-0B4D-4E8A-9C7F-12AB34CD56EF";
    expect(googleEventIdForItem(id)).toBe("3f2a9c1e0b4d4e8a9c7f12ab34cd56ef");
    expect(googleEventIdForItem(id)).toMatch(/^[0-9a-v]{5,1024}$/);
  });
  it("나날에서 만든 시각 일정을 insert 본문으로 (끝이 없으면 1시간, 메모는 설명)", () => {
    const item = { ...event("3f2a9c1e-0b4d-4e8a-9c7f-12ab34cd56ef", at("2026-12-04", "10:00"), at("2026-12-04", "11:30")), title: "치과", notes: "보험증" };
    expect(googleInsertBody(item)).toEqual({
      id: "3f2a9c1e0b4d4e8a9c7f12ab34cd56ef",
      summary: "치과",
      description: "보험증",
      start: { dateTime: "2026-12-04T01:00:00.000Z", timeZone: "Asia/Seoul" },
      end: { dateTime: "2026-12-04T02:30:00.000Z", timeZone: "Asia/Seoul" },
    });
    const noEnd = googleInsertBody({ ...item, notes: null, ends_at: null });
    expect(noEnd.end).toEqual({ dateTime: "2026-12-04T02:00:00.000Z", timeZone: "Asia/Seoul" });
    expect("description" in noEnd).toBe(false);
  });
  it("나날에서 만든 종일 일정은 date 로, end.date 는 마지막 날 다음 날(배타)", () => {
    const item = { ...event("3f2a9c1e-0b4d-4e8a-9c7f-12ab34cd56ef", at("2026-12-04", "00:00"), at("2026-12-06", "23:59")), all_day: true };
    const body = googleInsertBody(item);
    expect(body.start).toEqual({ date: "2026-12-04" });
    expect(body.end).toEqual({ date: "2026-12-07" });
    // Google 이 돌려준 값을 다시 읽으면 원래 항목과 같은 시각이 된다 (만든 직후 충돌로 보지 않는다)
    const back = mapGoogleEvent({ id: "g", start: body.start as { date: string }, end: body.end as { date: string }, summary: item.title })!;
    expect(eventDiffers({ ...item, source: "gcal", external_id: "g", external_url: null }, back)).toBe(false);
  });
  it("반복 일정의 회차 id 를 알아본다", () => {
    expect(isRecurringInstanceId("abc123_20261204T013000Z")).toBe(true);
    expect(isRecurringInstanceId("abc123_20261204")).toBe(true);
    expect(isRecurringInstanceId("abc123")).toBe(false);
    expect(isRecurringInstanceId(null)).toBe(false);
  });
  it("쓰기 전 충돌 확인: Google 값이 저장된 값과 같으면 안 다르다", () => {
    const g = mapGoogleEvent(base)!;
    const item = { ...event("x", g.startsAt, g.endsAt!), source: "gcal" as const, external_id: "g1", title: "회의" };
    expect(eventDiffers(item, g)).toBe(false);
    expect(eventDiffers({ ...item, title: "다른 제목" }, g)).toBe(true);
  });
});

describe("데스크톱 앱 내려받기 (/downloads)", () => {
  const asset = (name: string, size = 12_345_678) => ({ name, size, browser_download_url: `https://github.com/heesane/Nanal/releases/download/v0.0.1/${name}` });
  const release = (...names: string[]): Release => ({ tag_name: "v0.0.1", published_at: "2026-12-02T03:00:00Z", assets: names.map((n) => asset(n)) });

  it("dmg 하나만 있는 릴리스: macOS 만 고르고 Windows 는 비운다", () => {
    const picked = pickAssets(release("Agenda_0.0.1_universal.dmg", "Agenda_0.0.1_universal.app.tar.gz", "Agenda_0.0.1_universal.app.tar.gz.sig"));
    expect(picked.mac?.name).toBe("Agenda_0.0.1_universal.dmg");
    expect(picked.windowsExe).toBeUndefined();
    expect(picked.windowsMsi).toBeUndefined();
  });

  it("exe 와 msi 가 둘 다 있으면 exe(NSIS) 를 먼저, .sig 는 건너뛴다", () => {
    const picked = pickAssets(release("Agenda_0.0.2_x64-setup.exe.sig", "Agenda_0.0.2_x64_en-US.msi", "Agenda_0.0.2_x64-setup.exe", "Agenda_0.0.2_universal.dmg"));
    expect(picked.windowsExe?.name).toBe("Agenda_0.0.2_x64-setup.exe");
    expect(picked.windowsMsi?.name).toBe("Agenda_0.0.2_x64_en-US.msi");
    expect(picked.mac?.name).toBe("Agenda_0.0.2_universal.dmg");
  });

  it("릴리스가 없으면 아무것도 고르지 않는다", () => {
    expect(pickAssets(null)).toEqual({ mac: undefined, windowsExe: undefined, windowsMsi: undefined });
    expect(pickAssets(release())).toEqual({ mac: undefined, windowsExe: undefined, windowsMsi: undefined });
  });

  it("크기와 날짜를 보여 줄 모양으로 바꾼다", () => {
    expect(formatSize(12_345_678)).toBe("12.3MB");
    expect(formatSize(1_000)).toBe("0.1MB");
    expect(formatReleaseDate("2026-12-01T16:30:00Z")).toBe("2026년 12월 2일"); // 한국 시간으로 하루 넘어감
    expect(formatReleaseDate(null)).toBeNull();
  });

  it("방문자 OS를 가늠한다", () => {
    const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
    const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
    const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    expect(detectOs(undefined, MAC)).toBe("mac");
    expect(detectOs(undefined, WIN)).toBe("windows");
    expect(detectOs(undefined, IPHONE)).toBe("other");
    expect(detectOs(undefined, ANDROID)).toBe("other");
    expect(detectOs(undefined, MAC, 5)).toBe("other"); // iPadOS 는 UA 가 Mac 과 같다
    expect(detectOs(undefined, "Mozilla/5.0 (X11; Linux x86_64)")).toBe("other");
    // userAgentData.platform 이 있으면 그걸 먼저
    expect(detectOs("macOS", WIN)).toBe("mac");
    expect(detectOs("Windows", MAC)).toBe("windows");
    expect(detectOs("Android", MAC)).toBe("other");
    expect(detectOs("", WIN)).toBe("windows");
  });
});

describe("데스크톱 앱 버전 비교", () => {
  it("v0.0.4 부터 기본 브라우저 로그인", async () => {
    const { isVersionAtLeast } = await import("@/lib/tauri/external");
    const min = [0, 0, 4];
    expect(isVersionAtLeast("0.0.3", min)).toBe(false);
    expect(isVersionAtLeast("0.0.4", min)).toBe(true);
    expect(isVersionAtLeast("0.0.10", min)).toBe(true);
    expect(isVersionAtLeast("0.1.0", min)).toBe(true);
    expect(isVersionAtLeast("1.0.0", min)).toBe(true);
  });
});

describe("공유 일정", () => {
  const trip = { ...event("trip", at("2027-01-05", "00:00"), at("2027-01-08", "23:59")), all_day: true, user_id: "a" };
  it("여러 날 종일 일정은 걸친 날마다 나온다", () => {
    expect(eventDays(trip)).toEqual(["2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]);
    expect(eventDays(event("x", at("2027-01-05", "22:00"), at("2027-01-06", "01:00")))).toEqual(["2027-01-05"]);
  });
  it("오늘 화면 종일 일정에 여러 날 일정의 가운데 날도 들어간다", () => {
    const snap = { items: [trip], habitRules: [], checkins: [], reminders: [], userId: "a", members: [], locks: [] };
    expect(selectToday(snap, new Date(at("2027-01-07", "12:00"))).todayEvents.map((e) => e.id)).toEqual(["trip"]);
  });
  it("공유 표시: 멤버가 둘 이상이거나 남이 만든 공유 일정", () => {
    const child = { ...event("c", at("2027-01-06", "10:00"), at("2027-01-06", "11:00")), parent_id: "trip", user_id: "b" };
    const solo = { items: [trip, child], habitRules: [], checkins: [], reminders: [], userId: "a", members: [], locks: [] };
    expect(isSharedItem(solo, trip)).toBe(false);
    const m = (user_id: string, role: "owner" | "editor") => ({ event_id: "trip", user_id, role, display_name: user_id, joined_at: "", removed_at: null });
    const shared = { ...solo, members: [m("a", "owner"), m("b", "editor")] };
    expect(isSharedItem(shared, trip)).toBe(true);
    expect(isSharedItem(shared, child)).toBe(true);
    expect(isSharedItem({ ...solo, userId: "b" }, child)).toBe(true);
  });
  it("수정 중 문구는 받침에 맞춰 이/가", () => {
    expect(subjectOf("테드")).toBe("테드가");
    expect(subjectOf("은정")).toBe("은정이");
    expect(subjectOf("ted")).toBe("ted가");
  });
  it("연 버전과 다르면 저장하지 않고 최신 내용을 돌려준다", async () => {
    const repo = new LocalRepository(() => new Date(at("2026-12-02", "09:00")));
    const item = await repo.createItem({ kind: "event", title: "회의", starts_at: at("2026-12-03", "10:00") }, "manual");
    await repo.updateItem({ id: item.id, title: "회의 (먼저)" }, { expectedVersion: 1 });
    await expect(repo.updateItem({ id: item.id, title: "회의 (나중)" }, { expectedVersion: 1 })).rejects.toBeInstanceOf(VersionConflictError);
    const snap = await repo.loadSnapshot();
    expect(snap.items.find((i) => i.id === item.id)?.title).toBe("회의 (먼저)");
  });
});
