// 채팅 한 턴의 공통 부분: 맥락 문자열, 응답 형식, 도구 입력 검증, mock 응답기.
// 실제 Claude 호출(claude.ts)은 Deno 쪽에만 있고, 여기 것은 웹 데모 모드에서도 쓴다.

import { parseKoreanInput } from "./parse-ko.ts";
import { describeRRule, occursOn } from "./recurrence.ts";
import { TOOL_INPUT_SCHEMAS } from "./schemas.ts";
import { addDaysToKey, dayRangeUtc, formatKoDate, formatTime, relativeDayLabel, toDateKey } from "./time.ts";
import type { HabitRule, Item, StoredToolCall, ToolName } from "./types.ts";
import { DEFAULT_TIMEZONE } from "./types.ts";

export interface ChatTurnResult {
  reply: string;
  toolCalls: StoredToolCall[];
  /** "mock" 이면 AI 키 없이 규칙으로 답한 것 */
  engine: "claude" | "mock";
}

export interface ChatContext {
  now: Date;
  items: Item[];
  habitRules: HabitRule[];
  tz?: string;
}

export type ValidatedCall =
  | { ok: true; name: ToolName; input: unknown }
  | { ok: false; name: string; error: string };

/** AI 가 고른 도구 호출을 사용자 입력처럼 검증한다 */
export function validateToolCall(name: string, input: unknown): ValidatedCall {
  if (!(name in TOOL_INPUT_SCHEMAS)) return { ok: false, name, error: `모르는 도구: ${name}` };
  const schema = TOOL_INPUT_SCHEMAS[name as ToolName];
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, name, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  }
  return { ok: true, name: name as ToolName, input: parsed.data };
}

function itemLine(item: Item, rules: Map<string, HabitRule>, tz: string): string {
  const parts = [`[${item.kind}] id=${item.id} "${item.title}"`];
  if (item.kind === "event" && item.starts_at) {
    parts.push(item.all_day ? `${toDateKey(new Date(item.starts_at), tz)} 종일` : `${toDateKey(new Date(item.starts_at), tz)} ${formatTime(item.starts_at, tz)}`);
  }
  if (item.kind === "task") parts.push(item.due_at ? `마감 ${toDateKey(new Date(item.due_at), tz)}` : "마감 없음", item.done_at ? "완료" : "미완료");
  if (item.kind === "habit") {
    const r = rules.get(item.id);
    if (r) parts.push(`${describeRRule(r.rrule)} ${r.times.join(",")}`);
  }
  return `- ${parts.join(" · ")}`;
}

/** 대화 끝에 붙는 맥락 (현재 시각 + 오늘·내일 항목). 캐시 접두부 밖에 둔다 */
export function buildContextNote(ctx: ChatContext): string {
  const tz = ctx.tz ?? DEFAULT_TIMEZONE;
  const today = toDateKey(ctx.now, tz);
  const tomorrow = addDaysToKey(today, 1);
  const rules = new Map(ctx.habitRules.map((r) => [r.item_id, r]));
  const relevant = ctx.items.filter((item) => {
    if (item.kind === "habit") return true;
    if (item.kind === "task") return !item.done_at;
    if (!item.starts_at) return false;
    const key = toDateKey(new Date(item.starts_at), tz);
    return key === today || key === tomorrow;
  });
  const lines = relevant.slice(0, 60).map((i) => itemLine(i, rules, tz));
  return [
    `현재 시각: ${formatKoDate(today)} ${formatTime(ctx.now.toISOString(), tz)} (${tz}, ${ctx.now.toISOString()})`,
    "오늘·내일 일정, 남은 할 일, 습관:",
    lines.length ? lines.join("\n") : "- (없음)",
  ].join("\n");
}

let mockSeq = 0;
const mockId = () => `mock_${Date.now().toString(36)}_${(mockSeq++).toString(36)}`;

const SUPPLEMENT = /(영양제|비타민|오메가|유산균|철분|마그네슘|약)/;

function matchByTitle(items: Item[], text: string): Item | undefined {
  const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();
  const t = norm(text);
  const candidates = items.filter((i) => i.kind !== "event" && !(i.kind === "task" && i.done_at)).sort((a, b) => b.title.length - a.title.length);
  const direct = candidates.find((i) => t.includes(norm(i.title)) || norm(i.title).split(/[·,]/).some((part) => part.length >= 2 && t.includes(part)));
  if (direct) return direct;
  // "영양제 먹었어"처럼 묶음 이름으로 말하면 영양제 계열 습관이 하나일 때 그걸로 본다
  if (SUPPLEMENT.test(text)) {
    const supplements = candidates.filter((i) => i.kind === "habit" && SUPPLEMENT.test(i.title));
    if (supplements.length === 1) return supplements[0];
  }
  return undefined;
}

/**
 * 규칙 기반 가짜 AI. Claude 키가 없거나 AI_MOCK=1 일 때 쓴다.
 * 실제 Claude 와 같은 ChatTurnResult 를 돌려주므로 화면 쪽 코드는 차이를 모른다.
 */
export function mockChat(message: string, ctx: ChatContext): ChatTurnResult {
  const tz = ctx.tz ?? DEFAULT_TIMEZONE;
  const text = message.trim();
  const today = toDateKey(ctx.now, tz);
  const rules = new Map(ctx.habitRules.map((r) => [r.item_id, r]));

  // 1) 조회: "내일 뭐 있어?", "오늘 일정"
  if (/(뭐\s?있|일정\s?(알려|뭐|있)|스케줄|할\s?일\s?(뭐|알려))/.test(text)) {
    const offset = /모레/.test(text) ? 2 : /내일/.test(text) ? 1 : 0;
    const key = addDaysToKey(today, offset);
    const { start, end } = dayRangeUtc(key, tz);
    const events = ctx.items
      .filter((i) => i.kind === "event" && i.starts_at && new Date(i.starts_at) >= start && new Date(i.starts_at) < end)
      .sort((a, b) => (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));
    const tasks = ctx.items.filter((i) => i.kind === "task" && !i.done_at && i.due_at && toDateKey(new Date(i.due_at), tz) === key);
    const habits = ctx.items.filter((i) => i.kind === "habit" && rules.get(i.id) && occursOn(rules.get(i.id)!, key));
    const label = relativeDayLabel(key, today);
    const lines: string[] = [];
    for (const e of events) lines.push(`- ${e.all_day ? "종일" : formatTime(e.starts_at!, tz)} ${e.title}`);
    for (const t of tasks) lines.push(`- 마감: ${t.title}`);
    if (habits.length) lines.push(`- 습관: ${habits.map((h) => h.title).join(", ")}`);
    const reply = lines.length ? `${label}은 이렇게 있어.\n${lines.join("\n")}` : `${label}은 비어 있어. 쉬어도 되겠다.`;
    return {
      reply,
      engine: "mock",
      toolCalls: [{ id: mockId(), name: "list_items", status: "executed", input: { from: start.toISOString(), to: end.toISOString() } }],
    };
  }

  // 2) 체크: "영양제 먹었어", "보고서 끝냈어"
  if (/(먹었|했어|했음|끝냈|끝났|완료|다\s?했)/.test(text)) {
    const target = matchByTitle(ctx.items, text);
    if (target) {
      return {
        reply: target.kind === "habit" ? `오 좋아. ${target.title} 오늘 체크할까?` : `${target.title} 끝난 걸로 할까?`,
        engine: "mock",
        toolCalls: [{ id: mockId(), name: "complete_item", status: "proposed", input: { id: target.id, ...(target.kind === "habit" ? { date: today } : {}) } }],
      };
    }
    return { reply: "어떤 걸 했는지 못 찾았어. 이름으로 한 번만 더 말해 줄래?", engine: "mock", toolCalls: [] };
  }

  // 3) 영양제 복용 시간 질문
  if (/(영양제|비타민|오메가).*(언제|몇\s?시)/.test(text)) {
    const fatSoluble = /(오메가|비타민\s?d|비타민d|비타민\s?a|비타민\s?e|비타민\s?k)/i.test(text);
    const title = supplementTitle(text);
    const reply = fatSoluble
      ? "오메가3나 비타민D 같은 지용성은 기름기 있는 식사랑 같이 먹으면 흡수가 잘 돼. 보통 아침이나 점심 식후가 무난해. 약을 같이 먹고 있으면 약사한테 한 번 물어봐."
      : "수용성 비타민은 아무 때나 괜찮은데, 속이 쓰리면 식후가 편해. 처방약이랑 같이 먹으면 약사한테 확인해 봐.";
    return {
      reply: `${reply}\n아침 8시 30분 습관으로 만들어 둘까?`,
      engine: "mock",
      toolCalls: [{ id: mockId(), name: "create_item", status: "proposed", input: { kind: "habit", title, rrule: "FREQ=DAILY", times: ["08:30"] } }],
    };
  }

  // 4) 나머지는 만들기
  const parsed = parseKoreanInput(text, ctx.now, tz);
  if (parsed.kind === "event" && parsed.missingTime && parsed.dateKey) {
    return { reply: `${relativeDayLabel(parsed.dateKey, today)} ${parsed.title}, 몇 시야? 시간 알려 주면 바로 잡을게.`, engine: "mock", toolCalls: [] };
  }
  const input: Record<string, unknown> = { kind: parsed.kind, title: parsed.title };
  if (parsed.starts_at) input.starts_at = parsed.starts_at;
  if (parsed.ends_at) input.ends_at = parsed.ends_at;
  if (parsed.due_at) input.due_at = parsed.due_at;
  if (parsed.all_day !== undefined) input.all_day = parsed.all_day;
  if (parsed.rrule) input.rrule = parsed.rrule;
  if (parsed.kind === "habit") input.times = parsed.times;
  if (parsed.remind_before_min !== undefined) input.remind_before_min = parsed.remind_before_min;

  const v = validateToolCall("create_item", toOffsetIso(input, tz));
  if (!v.ok) return { reply: "음, 이건 어떻게 정리할지 모르겠어. 조금만 더 자세히 말해 줘.", engine: "mock", toolCalls: [] };

  const when =
    parsed.kind === "event" && parsed.starts_at
      ? `${relativeDayLabel(parsed.dateKey!, today)} ${formatTime(parsed.starts_at, tz)}`
      : parsed.kind === "task"
        ? parsed.dateKey ? `${relativeDayLabel(parsed.dateKey, today)}까지` : "마감 없이"
        : `${describeRRule(parsed.rrule!)} ${parsed.times.join(", ")}`;
  const kindLabel = { event: "일정", task: "할 일", habit: "습관" }[parsed.kind];
  return {
    reply: `${when} ${kindLabel}으로 만들까?`,
    engine: "mock",
    toolCalls: [{ id: mockId(), name: "create_item", status: "proposed", input: v.input }],
  };
}

/** "영양제 언제 먹는 게 좋아? 오메가3랑 비타민D" → "오메가3·비타민D" */
export function supplementTitle(text: string): string {
  const [question, rest = ""] = text.split(/[?？]/);
  const source = rest.trim() || question.split(/언제|몇\s?시/)[0];
  const names = source
    .split(/\s*(?:랑|이랑|하고|와|과|,|·|그리고)\s+|\s*(?:랑|이랑|하고)$/)
    .map((s) => s.replace(/(은|는|을|를|도)$/, "").trim())
    .filter(Boolean);
  return names.join("·").slice(0, 60) || "영양제";
}

/** UTC ISO("...Z")를 사용자 시간대 오프셋 표기("...+09:00")로 바꾼다. Claude 가 쓰는 형식과 맞춘다 */
export function toOffsetIso(input: Record<string, unknown>, tz = DEFAULT_TIMEZONE): Record<string, unknown> {
  const out = { ...input };
  for (const k of ["starts_at", "ends_at", "due_at"]) {
    const v = out[k];
    if (typeof v === "string" && v.endsWith("Z")) out[k] = isoWithOffset(new Date(v), tz);
  }
  return out;
}

export function isoWithOffset(date: Date, tz = DEFAULT_TIMEZONE): string {
  const key = toDateKey(date, tz);
  const time = formatTime(date.toISOString(), tz);
  // 서울 고정 +09:00. 다른 시간대는 Intl 로 오프셋 계산
  const offsetMin = Math.round((Date.parse(`${key}T${time}:00Z`) - Math.floor(date.getTime() / 60000) * 60000) / 60000);
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  return `${key}T${time}:00${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}
