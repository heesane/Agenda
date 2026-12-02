// 한국어 빠른 입력 파서.
// 쓰는 곳: (1) ⌘K 빠른 추가의 날짜·시간 하이라이트 (2) AI 키가 없거나 AI_MOCK=1 일 때의 가짜 AI.
// 완벽한 자연어 이해가 목표가 아니라 "내일 3시 치과", "영양제 아침 저녁", "금요일까지 보고서" 같은
// 짧은 입력을 확실히 처리하는 게 목표다. 애매하면 kind 를 추측하고 카드에서 Ted 가 고친다.

import { addDaysToKey, parseDateKey, toDateKey, weekdayOfKey, zonedParts, zonedToUtc } from "./time.ts";
import { DEFAULT_TIMEZONE, type ItemKind } from "./types.ts";

export type SpanType = "date" | "time" | "repeat" | "duration" | "deadline" | "remind";

export interface ParsedSpan {
  start: number;
  end: number;
  type: SpanType;
  text: string;
}

export interface ParsedInput {
  kind: ItemKind;
  title: string;
  dateKey?: string;
  times: string[];
  starts_at?: string;
  ends_at?: string;
  due_at?: string;
  all_day?: boolean;
  rrule?: string;
  remind_before_min?: number;
  spans: ParsedSpan[];
  /** 일정처럼 보이는데 시각이 없을 때 */
  missingTime: boolean;
  /**
   * 규칙만으로 종류를 못 정했을 때 (날짜는 있는데 시각·"까지"·일정 낱말이 없음. 예: "12/25 여자친구와 데이트").
   * kind 는 일단 task 지만, 빠른 추가는 AI 를 쓸 수 있으면 AI 에게 넘긴다.
   */
  ambiguous?: boolean;
  /**
   * 규칙으로 읽긴 했지만 결과가 어색할 때. 제목에 날짜·시각·요일 조각이 남았거나("1월 5일부터 10일까지 제주 여행" → "10일 제주 여행"),
   * 기간("~부터 ~까지")처럼 규칙이 다 못 담는 말이 있다. 빠른 추가는 AI 를 쓸 수 있으면 AI 에게 다듬어 달라고 넘긴다.
   */
  rough?: boolean;
}

/** 제목에 남으면 안 되는 날짜·시각·반복 조각 */
const LEFTOVER_WHEN = /\d{1,2}\s?(월|일|시|분)(?![가-힣])|\d{1,2}\/\d{1,2}|(?<![가-힣])[월화수목금토일]{2,}(?![가-힣])|[월화수목금토일]요일|매(일|주|월)|(다음|이번)\s?주|오늘|내일|모레/;
/** 규칙이 한 덩어리로 못 담는 기간 표현 */
const RANGE_WORDS = /부터|\d\s?~\s?\d/;

const WEEKDAY_CHARS = "일월화수목금토";
const DAY_PART_TIMES: Record<string, string> = {
  새벽: "06:00",
  아침: "08:00",
  오전: "10:00",
  점심: "12:30",
  오후: "15:00",
  저녁: "19:00",
  밤: "22:00",
  자기전: "23:00",
  "자기 전": "23:00",
};
const HABIT_WORDS = /(영양제|비타민|오메가|약\b|약을|복용|운동|스트레칭|명상|물\s?마시|독서|일기|산책|러닝|조깅|양치|플랭크|스쿼트|푸시업|요가|공부)/;
const EVENT_WORDS = /(회의|미팅|약속|병원|치과|진료|면접|수업|예약|모임|식사|저녁 약속|점심 약속|통화|발표|세미나|콘서트|영화)/;

interface Ctx {
  text: string;
  spans: ParsedSpan[];
  taken: boolean[];
}

function claim(ctx: Ctx, re: RegExp, type: SpanType): RegExpExecArray | null {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  const global = re.global ? re : new RegExp(re.source, re.flags + "g");
  global.lastIndex = 0;
  while ((m = global.exec(ctx.text))) {
    const start = m.index;
    const end = start + m[0].length;
    if (m[0].length === 0) { global.lastIndex++; continue; }
    let free = true;
    for (let i = start; i < end; i++) if (ctx.taken[i]) { free = false; break; }
    if (!free) continue;
    for (let i = start; i < end; i++) ctx.taken[i] = true;
    ctx.spans.push({ start, end, type, text: m[0] });
    return m;
  }
  return null;
}

function to24(hour: number, minute: number, meridiem: string | undefined): string {
  let h = hour;
  if (meridiem === "오후" || meridiem === "저녁" || meridiem === "밤") {
    if (h < 12) h += 12;
  } else if (meridiem === "오전" || meridiem === "아침" || meridiem === "새벽") {
    if (h === 12) h = 0;
  } else if (!meridiem) {
    // 오전·오후 없이 "3시"라고 하면 보통 오후다. 7~11시는 오전, 12시는 정오.
    if (h >= 1 && h <= 6) h += 12;
  }
  return `${String(h % 24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** 다음 그 요일. 오늘이 그 요일이면 오늘 */
function nextWeekday(todayKey: string, weekday: number, weekOffset: 0 | 1 | null): string {
  const today = weekdayOfKey(todayKey);
  if (weekOffset === null) {
    const diff = (weekday - today + 7) % 7;
    return addDaysToKey(todayKey, diff);
  }
  // 이번 주/다음 주: 월요일 시작 주 기준
  const mondayDiff = today === 0 ? -6 : 1 - today;
  const monday = addDaysToKey(todayKey, mondayDiff + weekOffset * 7);
  const idx = weekday === 0 ? 6 : weekday - 1;
  return addDaysToKey(monday, idx);
}

export function parseKoreanInput(input: string, now: Date, tz = DEFAULT_TIMEZONE): ParsedInput {
  const text = input.replace(/\s+/g, " ").trim();
  const ctx: Ctx = { text, spans: [], taken: new Array(text.length).fill(false) };
  const todayKey = toDateKey(now, tz);
  let dateKey: string | undefined;
  const times: string[] = [];
  let rrule: string | undefined;
  let durationMin: number | undefined;
  let remindBefore: number | undefined;
  let deadline = false;

  // ── 알림 ("10분 전에 알려줘", "1시간 전 알림")
  const remind = claim(ctx, /(\d{1,3})\s?(분|시간)\s?전(에)?\s?(알려\s?줘|알림|알려주세요)?/g, "remind");
  if (remind) remindBefore = Number(remind[1]) * (remind[2] === "시간" ? 60 : 1);

  // ── 반복
  const repeatPatterns: [RegExp, (m: RegExpExecArray) => string][] = [
    [/평일(마다)?/g, () => "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"],
    [/주말(마다)?/g, () => "FREQ=WEEKLY;BYDAY=SA,SU"],
    [/매주\s?([월화수목금토일](?:[,·\s]?[월화수목금토일])*)\s?요일?/g, (m) => weeklyRule(m[1])],
    [/(?<![가-힣])([월화수목금토일]{2,})(?:요일)?마다/g, (m) => weeklyRule(m[1])],
    [/(?<![가-힣])([월화수목금토일]{3,})(?![가-힣])/g, (m) => weeklyRule(m[1])],
    // "화목 저녁 7시 헬스" 처럼 두 요일만 붙여 쓴 것. 같은 글자 둘("일일")과 낱말로 흔한 "금일·수일"은 뺀다
    [/(?<![가-힣])(?!금일|수일)([월화수목금토일])(?!\1)([월화수목금토일])(?![가-힣])/g, (m) => weeklyRule(m[1] + m[2])],
    [/매월\s?(\d{1,2})일/g, (m) => `FREQ=MONTHLY;BYMONTHDAY=${Number(m[1])}`],
    [/(\d{1,2})일마다/g, (m) => `FREQ=DAILY;INTERVAL=${Number(m[1])}`],
    [/매주/g, () => `FREQ=WEEKLY`],
    [/매일|날마다|하루\s?한\s?번/g, () => "FREQ=DAILY"],
  ];
  for (const [re, build] of repeatPatterns) {
    const m = claim(ctx, re, "repeat");
    if (m) { rrule = build(m); break; }
  }

  // ── 날짜
  const datePatterns: [RegExp, (m: RegExpExecArray) => string | undefined][] = [
    [/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/g, (m) => key(Number(m[1]), Number(m[2]), Number(m[3]))],
    [/(\d{1,2})월\s?(\d{1,2})일/g, (m) => futureMonthDay(todayKey, Number(m[1]), Number(m[2]))],
    // "12/25일" 처럼 뒤에 "일"을 붙여 써도 날짜에 넣는다 (안 그러면 "일"이 제목에 남는다)
    [/(?<!\d)(\d{1,2})\/(\d{1,2})(?!\d)(일(?![가-힣]))?/g, (m) => futureMonthDay(todayKey, Number(m[1]), Number(m[2]))],
    [/(다음\s?주|담주|이번\s?주)\s?([월화수목금토일])요일?/g, (m) => nextWeekday(todayKey, WEEKDAY_CHARS.indexOf(m[2]), m[1].startsWith("이번") ? 0 : 1)],
    [/(?<![가-힣])([월화수목금토일])요일/g, (m) => nextWeekday(todayKey, WEEKDAY_CHARS.indexOf(m[1]), null)],
    [/오늘/g, () => todayKey],
    [/내일/g, () => addDaysToKey(todayKey, 1)],
    [/모레/g, () => addDaysToKey(todayKey, 2)],
    [/글피/g, () => addDaysToKey(todayKey, 3)],
    [/(\d{1,2})일\s?(뒤|후)/g, (m) => addDaysToKey(todayKey, Number(m[1]))],
    [/(\d)주\s?(뒤|후)/g, (m) => addDaysToKey(todayKey, Number(m[1]) * 7)],
    [/(?<![\d월])(\d{1,2})일(?![마뒤후])/g, (m) => futureDayOfMonth(todayKey, Number(m[1]))],
  ];
  if (!rrule) {
    for (const [re, build] of datePatterns) {
      const m = claim(ctx, re, "date");
      if (m) { dateKey = build(m); break; }
    }
  }

  // ── 마감 ("까지")
  if (claim(ctx, /까지/g, "deadline")) deadline = true;

  // ── 길이 ("1시간 동안", "30분짜리")
  const dur = claim(ctx, /(\d{1,2})\s?(시간|분)\s?(동안|짜리)/g, "duration");
  if (dur) durationMin = Number(dur[1]) * (dur[2] === "시간" ? 60 : 1);

  // ── 시각: 구체적인 것 먼저, 여러 개 허용 (습관 "8시, 20시")
  const timeRe = /(오전|오후|아침|저녁|밤|새벽)?\s?(\d{1,2})\s?시(?!간)\s?(반|(\d{1,2})\s?분)?|(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g;
  for (let guard = 0; guard < 6; guard++) {
    const m = claim(ctx, timeRe, "time");
    if (!m) break;
    if (m[5] !== undefined) {
      times.push(`${m[5].padStart(2, "0")}:${m[6]}`);
    } else {
      const minute = m[3] === "반" ? 30 : m[4] ? Number(m[4]) : 0;
      times.push(to24(Number(m[2]), minute, m[1]));
    }
  }
  // 시간대 낱말 ("아침 저녁", "점심")
  const dayPartTimes = new Set<string>();
  for (let guard = 0; guard < 6; guard++) {
    const m = claim(ctx, /(새벽|아침|점심|저녁|자기\s?전|(?<![가-힣])밤(?![가-힣]))/g, "time");
    if (!m) break;
    const t = DAY_PART_TIMES[m[1].replace(/\s/g, "") === "자기전" ? "자기전" : m[1]];
    if (t && !times.includes(t)) { times.push(t); dayPartTimes.add(t); }
  }
  times.sort();

  // ── 제목: 잡힌 조각을 지우고 남은 말
  let title = "";
  for (let i = 0; i < text.length; i++) title += ctx.taken[i] ? " " : text[i];
  title = cleanTitle(title);

  // ── 종류 판단
  const habitLike = HABIT_WORDS.test(text);
  let kind: ItemKind;
  if (rrule) kind = "habit";
  else if (deadline) kind = "task";
  else if (!dateKey && times.length > 0 && habitLike) kind = "habit";
  else if (dateKey && times.length > 0) kind = "event";
  else if (!dateKey && times.length > 0) kind = EVENT_WORDS.test(text) ? "event" : habitLike ? "habit" : "event";
  else if (dateKey && EVENT_WORDS.test(text)) kind = "event";
  else kind = "task";
  const ambiguous = kind === "task" && !deadline && Boolean(dateKey) && times.length === 0;

  if (kind === "habit" && !rrule) rrule = "FREQ=DAILY";
  // 습관의 "저녁"은 식후 기준 20시가 자연스럽다 (일정의 "저녁"은 19시)
  if (kind === "habit" && dayPartTimes.has("19:00")) {
    times.splice(times.indexOf("19:00"), 1, "20:00");
    times.sort();
  }
  if (kind === "habit" && times.length === 0) times.push("09:00");

  const result: ParsedInput = { kind, title: title || text, times, spans: ctx.spans.sort((a, b) => a.start - b.start), missingTime: false };
  if (rrule) result.rrule = rrule;
  if (remindBefore !== undefined) result.remind_before_min = remindBefore;
  if (ambiguous) result.ambiguous = true;
  if (LEFTOVER_WHEN.test(result.title) || RANGE_WORDS.test(text)) result.rough = true;

  if (kind === "event") {
    let day = dateKey;
    if (!day) {
      // 날짜 없이 시각만: 오늘 그 시각이 지났으면 내일
      const nowMin = zonedParts(now, tz).hour * 60 + zonedParts(now, tz).minute;
      const [h, mi] = (times[0] ?? "09:00").split(":").map(Number);
      day = h * 60 + mi <= nowMin ? addDaysToKey(todayKey, 1) : todayKey;
    }
    result.dateKey = day;
    if (times.length > 0) {
      const start = zonedToUtc(day, times[0], tz);
      result.starts_at = start.toISOString();
      const endMin = durationMin ?? 60;
      result.ends_at = (times[1] && times[1] > times[0] ? zonedToUtc(day, times[1], tz) : new Date(start.getTime() + endMin * 60000)).toISOString();
      result.all_day = false;
    } else {
      result.starts_at = zonedToUtc(day, "00:00", tz).toISOString();
      result.all_day = true;
      result.missingTime = true;
    }
  } else if (kind === "task") {
    if (dateKey) {
      result.dateKey = dateKey;
      result.due_at = zonedToUtc(dateKey, times[0] ?? "23:59", tz).toISOString();
    }
  }
  return result;
}

function key(y: number, m: number, d: number): string | undefined {
  if (m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function futureMonthDay(todayKey: string, month: number, day: number): string | undefined {
  const t = parseDateKey(todayKey);
  const candidate = key(t.year, month, day);
  if (!candidate) return undefined;
  return candidate < todayKey ? key(t.year + 1, month, day) : candidate;
}

function futureDayOfMonth(todayKey: string, day: number): string | undefined {
  const t = parseDateKey(todayKey);
  if (day < 1 || day > 31) return undefined;
  if (day >= t.day) return key(t.year, t.month, day);
  return t.month === 12 ? key(t.year + 1, 1, day) : key(t.year, t.month + 1, day);
}

const DAY_CODE: Record<string, string> = { 월: "MO", 화: "TU", 수: "WE", 목: "TH", 금: "FR", 토: "SA", 일: "SU" };

function weeklyRule(days: string): string {
  const codes = [...new Set([...days].filter((c) => c in DAY_CODE).map((c) => DAY_CODE[c]))];
  const order = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
  codes.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return codes.length ? `FREQ=WEEKLY;BYDAY=${codes.join(",")}` : "FREQ=WEEKLY";
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .replace(/(알려\s?줘|잡아\s?줘|추가해\s?줘|넣어\s?줘|등록해\s?줘|만들어\s?줘|해야\s?함|해야\s?해|해야지|하기)\s*$/u, "")
    .replace(/^(에|에는|은|는|이|가|을|를|,|·)\s+/u, "")
    .replace(/\s(에|에는|부터|마다|쯤|정도|,|·)(?=\s|$)/gu, " ")
    .replace(/\s+(에|은|는|을|를)$/u, "")
    .replace(/\s+/g, " ")
    .trim();
}
