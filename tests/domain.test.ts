import { describe, expect, it } from "vitest";
import { buildContextNote, isoWithOffset, mockChat, supplementTitle, validateToolCall } from "@shared/chat-core.ts";
import { parseKoreanInput } from "@shared/parse-ko.ts";
import { computeStreak, describeRRule, isValidRRule, occursOn, parseRRule } from "@shared/recurrence.ts";
import { buildFixedReminders, filterPrepCandidates } from "@shared/reminders.ts";
import { createItemInput } from "@shared/schemas.ts";
import { addDaysToKey, isInQuietHours, startOfWeekKey, toDateKey, toTimeKey, zonedToUtc } from "@shared/time.ts";
import { toolDefs, CHAT_TOOL_NAMES } from "@shared/tools.ts";
import type { HabitRule, Item } from "@shared/types.ts";

// 2026-12-01 (화) 10:00 KST
const NOW = new Date("2026-12-01T01:00:00Z");

function item(partial: Partial<Item>): Item {
  return {
    id: "i1",
    user_id: "u",
    kind: "task",
    title: "제목",
    notes: null,
    starts_at: null,
    ends_at: null,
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
    ...partial,
  };
}

describe("time", () => {
  it("서울 날짜·시각으로 바꾼다", () => {
    expect(toDateKey(new Date("2026-12-01T15:30:00Z"))).toBe("2026-12-02");
    expect(toTimeKey(new Date("2026-12-01T15:30:00Z"))).toBe("00:30");
  });
  it("서울 시각을 UTC 로 바꾼다", () => {
    expect(zonedToUtc("2026-12-02", "15:00").toISOString()).toBe("2026-12-02T06:00:00.000Z");
  });
  it("주 시작은 월요일", () => {
    expect(startOfWeekKey("2026-12-01")).toBe("2026-11-30");
    expect(startOfWeekKey("2026-12-06")).toBe("2026-11-30");
    expect(addDaysToKey("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("자정을 넘는 알림 금지 시간대", () => {
    expect(isInQuietHours(zonedToUtc("2026-12-01", "23:30"), "23:00", "07:00")).toBe(true);
    expect(isInQuietHours(zonedToUtc("2026-12-01", "06:59"), "23:00", "07:00")).toBe(true);
    expect(isInQuietHours(zonedToUtc("2026-12-01", "07:00"), "23:00", "07:00")).toBe(false);
  });
  it("오프셋 ISO", () => {
    expect(isoWithOffset(new Date("2026-12-02T06:00:00Z"))).toBe("2026-12-02T15:00:00+09:00");
  });
});

describe("recurrence", () => {
  const daily: Pick<HabitRule, "rrule" | "start_date" | "end_date"> = { rrule: "FREQ=DAILY", start_date: "2026-11-01", end_date: null };
  it("규칙을 검증한다", () => {
    expect(isValidRRule("FREQ=WEEKLY;BYDAY=MO,WE,FR")).toBe(true);
    expect(isValidRRule("FREQ=HOURLY")).toBe(false);
    expect(isValidRRule("FREQ=DAILY;BYDAY=MO")).toBe(false);
    expect(parseRRule("RRULE:FREQ=DAILY;INTERVAL=2").interval).toBe(2);
  });
  it("주간 규칙", () => {
    const mwf = { rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR", start_date: "2026-11-01", end_date: null };
    expect(occursOn(mwf, "2026-11-30")).toBe(true); // 월
    expect(occursOn(mwf, "2026-12-01")).toBe(false); // 화
    expect(occursOn(daily, "2026-10-31")).toBe(false);
  });
  it("연속 기록: 오늘 안 했으면 어제부터 센다", () => {
    const done = new Set(["2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(computeStreak(daily, done, "2026-12-01")).toBe(3);
    done.add("2026-12-01");
    expect(computeStreak(daily, done, "2026-12-01")).toBe(4);
    expect(computeStreak(daily, new Set(["2026-11-29"]), "2026-12-01")).toBe(0);
  });
  it("주 3회 습관은 쉬는 날을 건너뛴다", () => {
    const mwf = { rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR", start_date: "2026-11-01", end_date: null };
    expect(computeStreak(mwf, new Set(["2026-11-25", "2026-11-27", "2026-11-30"]), "2026-12-01")).toBe(3);
  });
  it("한국어 설명", () => {
    expect(describeRRule("FREQ=DAILY")).toBe("매일");
    expect(describeRRule("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR")).toBe("평일");
    expect(describeRRule("FREQ=WEEKLY;BYDAY=MO,WE,FR")).toBe("매주 월·수·금");
  });
});

describe("parseKoreanInput", () => {
  it("내일 3시 치과 → 일정", () => {
    const r = parseKoreanInput("내일 3시 치과", NOW);
    expect(r.kind).toBe("event");
    expect(r.title).toBe("치과");
    expect(r.starts_at).toBe("2026-12-02T06:00:00.000Z");
    expect(r.spans.map((s) => s.type)).toEqual(["date", "time"]);
  });
  it("영양제 아침 저녁 → 습관 08:00, 20:00", () => {
    const r = parseKoreanInput("영양제 아침 저녁", NOW);
    expect(r.kind).toBe("habit");
    expect(r.title).toBe("영양제");
    expect(r.times).toEqual(["08:00", "20:00"]);
    expect(r.rrule).toBe("FREQ=DAILY");
  });
  it("금요일까지 보고서 → 할 일", () => {
    const r = parseKoreanInput("금요일까지 보고서 쓰기", NOW);
    expect(r.kind).toBe("task");
    expect(r.title).toBe("보고서 쓰기");
    expect(r.dateKey).toBe("2026-12-04");
  });
  it("12/25일 처럼 '일'을 붙여도 제목에 남지 않는다", () => {
    for (const t of ["12/25일 여자친구와 데이트", "12/25 여자친구와 데이트"]) {
      const r = parseKoreanInput(t, NOW);
      expect(r.title).toBe("여자친구와 데이트");
      expect(r.dateKey).toBe("2026-12-25");
      expect(r.spans[0]).toMatchObject({ start: 0, type: "date" });
    }
  });
  it("날짜만 있고 종류 단서가 없으면 애매함으로 표시한다", () => {
    expect(parseKoreanInput("12/25 여자친구와 데이트", NOW).ambiguous).toBe(true);
    expect(parseKoreanInput("금요일까지 보고서 쓰기", NOW).ambiguous).toBeUndefined();
    expect(parseKoreanInput("오늘 오후 3시 치과", NOW).ambiguous).toBeUndefined();
    expect(parseKoreanInput("장보기", NOW).ambiguous).toBeUndefined();
  });
  it("다음 주 화요일 오전 10시 반 회의", () => {
    const r = parseKoreanInput("다음 주 화요일 오전 10시 반 회의", NOW);
    expect(r.kind).toBe("event");
    expect(r.dateKey).toBe("2026-12-08");
    expect(r.times).toEqual(["10:30"]);
  });
  it("월수금 운동 저녁 7시 → 주간 습관", () => {
    const r = parseKoreanInput("월수금 운동 저녁 7시", NOW);
    expect(r.kind).toBe("habit");
    expect(r.rrule).toBe("FREQ=WEEKLY;BYDAY=MO,WE,FR");
    expect(r.times).toEqual(["19:00"]);
  });
  it("화목 저녁 7시 헬스 → 두 요일 습관", () => {
    const r = parseKoreanInput("화목 저녁 7시 헬스", NOW);
    expect(r.kind).toBe("habit");
    expect(r.rrule).toBe("FREQ=WEEKLY;BYDAY=TU,TH");
    expect(r.times).toEqual(["19:00"]);
    expect(r.title).toBe("헬스");
    // 낱말 안의 요일 글자나 "금일"은 반복으로 읽지 않는다
    expect(parseKoreanInput("화목한 저녁 모임", NOW).rrule).toBeUndefined();
    expect(parseKoreanInput("금일 오후 3시 회의", NOW).rrule).toBeUndefined();
  });
  it("결과가 어색하면 rough (빠른 추가가 AI 에게 넘긴다)", () => {
    // 기간: 규칙은 1월 5일 마감 할 일 "10일 제주 여행"으로 읽는다
    expect(parseKoreanInput("1월 5일부터 10일까지 제주 여행", NOW).rough).toBe(true);
    // 날짜가 둘: 하나가 제목에 남는다
    expect(parseKoreanInput("내일 모레 중에 장보기", NOW).rough).toBe(true);
    // 깔끔하게 읽히는 문장은 그대로
    for (const t of ["매일 아침 8시 영양제", "화목 저녁 7시 헬스", "금요일까지 자격증 1과목 정리", "오늘 오후 3시 치과", "12/25 여자친구와 데이트", "장보기"]) {
      expect(parseKoreanInput(t, NOW).rough, t).toBeUndefined();
    }
  });
  it("12월 24일 저녁 약속 → 시각 있는 일정", () => {
    const r = parseKoreanInput("12월 24일 저녁 약속", NOW);
    expect(r.kind).toBe("event");
    expect(r.dateKey).toBe("2026-12-24");
    expect(r.times).toEqual(["19:00"]);
  });
  it("1시간 동안은 시각이 아니다", () => {
    const r = parseKoreanInput("내일 2시 1시간 동안 회의", NOW);
    expect(r.times).toEqual(["14:00"]);
    expect(new Date(r.ends_at!).getTime() - new Date(r.starts_at!).getTime()).toBe(3600_000);
  });
  it("날짜만 있는 일정은 시각을 물어봐야 한다", () => {
    const r = parseKoreanInput("모레 병원", NOW);
    expect(r.kind).toBe("event");
    expect(r.missingTime).toBe(true);
  });
  it("그냥 할 일", () => {
    const r = parseKoreanInput("우유 사기", NOW);
    expect(r.kind).toBe("task");
    expect(r.due_at).toBeUndefined();
  });
});

describe("schemas", () => {
  it("일정은 시작 시각이 필요하다", () => {
    expect(createItemInput.safeParse({ kind: "event", title: "회의" }).success).toBe(false);
    expect(createItemInput.safeParse({ kind: "event", title: "회의", starts_at: "2026-12-02T15:00:00+09:00" }).success).toBe(true);
  });
  it("습관은 시각과 올바른 반복 규칙이 필요하다", () => {
    expect(createItemInput.safeParse({ kind: "habit", title: "약", rrule: "FREQ=DAILY", times: ["08:00"] }).success).toBe(true);
    expect(createItemInput.safeParse({ kind: "habit", title: "약", rrule: "FREQ=SECONDLY", times: ["08:00"] }).success).toBe(false);
    expect(createItemInput.safeParse({ kind: "habit", title: "약", times: ["25:00"] }).success).toBe(false);
  });
  it("도구 정의는 JSON 스키마를 가진다", () => {
    const defs = toolDefs(CHAT_TOOL_NAMES);
    expect(defs.map((d) => d.name)).toEqual(["create_item", "update_item", "complete_item", "list_items"]);
    expect(defs[0].input_schema.type).toBe("object");
    expect(defs[0].input_schema).not.toHaveProperty("$schema");
  });
  it("모르는 도구는 거른다", () => {
    expect(validateToolCall("delete_everything", {}).ok).toBe(false);
  });
});

describe("reminders", () => {
  it("일정 10분 전 알림", () => {
    const r = buildFixedReminders(item({ kind: "event", title: "치과", starts_at: "2026-12-02T06:00:00Z" }), null, { now: NOW });
    expect(r).toHaveLength(1);
    expect(r[0].fire_at).toBe("2026-12-02T05:50:00.000Z");
  });
  it("할 일은 마감일 아침 9시", () => {
    const r = buildFixedReminders(item({ kind: "task", due_at: "2026-12-04T14:59:00Z" }), null, { now: NOW });
    expect(r[0].fire_at).toBe("2026-12-04T00:00:00.000Z");
  });
  it("습관은 오늘 남은 것과 내일 것만", () => {
    const rule = { rrule: "FREQ=DAILY", times: ["08:00", "20:00"], start_date: "2026-11-01", end_date: null };
    const r = buildFixedReminders(item({ kind: "habit", title: "영양제" }), rule, { now: NOW });
    // 오늘 08:00 은 지났고, 오늘 20:00 + 내일 08:00·20:00
    expect(r.map((x) => x.fire_at)).toEqual(["2026-12-01T11:00:00.000Z", "2026-12-01T23:00:00.000Z", "2026-12-02T11:00:00.000Z"]);
  });
  it("준비 알림 안전장치", () => {
    const ctx = { now: NOW, quietFrom: "23:00", quietTo: "07:00", existing: [], itemIds: new Set(["a"]) };
    const res = filterPrepCandidates(
      [
        { item_id: "a", body: "보험증 챙기기", fire_at: zonedToUtc("2026-12-01", "21:00").toISOString() },
        { item_id: "a", body: "출발해", fire_at: zonedToUtc("2026-12-02", "09:00").toISOString() },
        { item_id: "a", body: "하나 더", fire_at: zonedToUtc("2026-12-02", "09:30").toISOString() },
        { body: "새벽 알림", fire_at: zonedToUtc("2026-12-02", "03:00").toISOString() },
        { body: "먼 미래", fire_at: zonedToUtc("2026-12-05", "10:00").toISOString() },
        { item_id: "zzz", body: "없는 항목", fire_at: zonedToUtc("2026-12-01", "15:00").toISOString() },
      ],
      ctx,
    );
    expect(res.accepted.map((a) => a.body)).toEqual(["보험증 챙기기", "출발해"]);
    expect(res.rejected.map((r) => r.reason).sort()).toEqual(["48시간 밖", "알림 금지 시간대", "없는 항목", "항목당 한도 초과"].sort());
  });
});

describe("mockChat", () => {
  const habit = item({ id: "h1", kind: "habit", title: "영양제" });
  const rule: HabitRule = { item_id: "h1", rrule: "FREQ=DAILY", times: ["08:00"], start_date: "2026-11-01", end_date: null };
  const event = item({ id: "e1", kind: "event", title: "회의", starts_at: "2026-12-02T05:00:00Z" });
  const ctx = { now: NOW, items: [habit, event], habitRules: [rule] };

  it("만들기 제안", () => {
    const r = mockChat("내일 3시 치과", ctx);
    expect(r.toolCalls[0].name).toBe("create_item");
    expect(r.toolCalls[0].status).toBe("proposed");
    expect((r.toolCalls[0].input as { starts_at: string }).starts_at).toBe("2026-12-02T15:00:00+09:00");
  });
  it("조회는 바로 답한다", () => {
    const r = mockChat("내일 뭐 있어?", ctx);
    expect(r.reply).toContain("14:00 회의");
    expect(r.toolCalls[0].status).toBe("executed");
  });
  it("체크 제안", () => {
    const r = mockChat("영양제 먹었어", ctx);
    expect(r.toolCalls[0]).toMatchObject({ name: "complete_item", input: { id: "h1", date: "2026-12-01" } });
  });
  it("시각 없는 일정은 되묻는다", () => {
    expect(mockChat("모레 병원", ctx).toolCalls).toHaveLength(0);
  });
  it("영양제 질문은 답 + 습관 제안", () => {
    const r = mockChat("영양제 언제 먹는 게 좋아? 오메가3랑 비타민D", ctx);
    expect(r.reply).toContain("지용성");
    expect(r.toolCalls[0].name).toBe("create_item");
  });
  it("영양제 이름만 제목으로", () => {
    expect(supplementTitle("영양제 언제 먹는 게 좋아? 오메가3랑 비타민D")).toBe("오메가3·비타민D");
    expect(supplementTitle("유산균 언제 먹어?")).toBe("유산균");
  });
  it("맥락 문자열에 현재 시각과 id 가 들어간다", () => {
    const note = buildContextNote(ctx);
    expect(note).toContain("12월 1일 (화) 10:00");
    expect(note).toContain("id=e1");
  });
});
