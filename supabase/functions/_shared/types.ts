// 웹 앱과 Edge Functions 가 함께 쓰는 도메인 타입.
// 이 폴더의 파일은 Deno 와 Next 양쪽에서 import 되므로 확장자를 붙이고,
// 외부 의존성은 zod 하나만 쓴다.

export const ITEM_KINDS = ["event", "task", "habit"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const ITEM_SOURCES = ["chat", "manual", "gcal"] as const;
export type ItemSource = (typeof ITEM_SOURCES)[number];

export interface Item {
  id: string;
  user_id: string;
  kind: ItemKind;
  title: string;
  notes: string | null;
  /** event: 시작 시각 (ISO, timestamptz) */
  starts_at: string | null;
  /** event: 끝 시각 */
  ends_at: string | null;
  /** task: 마감 (ISO). 없을 수도 있다 */
  due_at: string | null;
  all_day: boolean;
  timezone: string;
  source: ItemSource;
  external_id: string | null;
  /** gcal: Google Calendar 에서 그 일정을 여는 주소 (htmlLink) */
  external_url: string | null;
  /** task 완료 시각. habit 은 checkins 로 체크한다 */
  done_at: string | null;
  created_at: string;
  /** 공유 여행의 세부 일정이면 그 여행(종일 일정) id */
  parent_id: string | null;
  /** 고칠 때마다 1씩 오른다. 저장할 때 연 버전과 같아야 저장된다 (db/08) */
  version: number;
}

export const TRIP_ROLES = ["owner", "editor", "viewer"] as const;
export type TripRole = (typeof TRIP_ROLES)[number];

/** 공유 여행 멤버 (event_members) */
export interface TripMember {
  event_id: string;
  user_id: string;
  role: TripRole;
  display_name: string;
  joined_at: string;
  removed_at: string | null;
}

/** 세부 일정 편집 잠금 (event_locks). expires_at 이 지나면 없는 것과 같다 */
export interface ItemLock {
  event_id: string;
  user_id: string;
  display_name: string;
  expires_at: string;
}

export interface HabitRule {
  item_id: string;
  /** RFC 5545 RRULE 본문. 예: "FREQ=DAILY", "FREQ=WEEKLY;BYDAY=MO,WE,FR" */
  rrule: string;
  /** 하루 중 체크 시각들 "HH:mm" (Asia/Seoul) */
  times: string[];
  /** YYYY-MM-DD */
  start_date: string;
  end_date: string | null;
}

export interface Checkin {
  item_id: string;
  user_id: string;
  /** YYYY-MM-DD (Asia/Seoul) */
  date: string;
  done_at: string;
}

export const REMINDER_KINDS = ["fixed", "prep"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export const REMINDER_STATUSES = ["pending", "sent", "failed", "dismissed"] as const;
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];

export interface Reminder {
  id: string;
  item_id: string | null;
  user_id: string;
  kind: ReminderKind;
  body: string;
  created_by: "user" | "ai";
  fire_at: string;
  status: ReminderStatus;
  sent_at: string | null;
}

export type DevicePlatform = "web" | "windows" | "mac";

export interface Device {
  id: string;
  user_id: string;
  platform: DevicePlatform;
  push_endpoint: string | null;
  p256dh: string | null;
  auth: string | null;
  last_seen_at: string;
}

/** 채팅 기록에 남기는 도구 호출. 쓰기 도구는 status 로 확정 여부를 기록한다 */
export interface StoredToolCall {
  id: string;
  name: ToolName;
  input: unknown;
  status: "proposed" | "applied" | "dismissed" | "executed";
}

export interface Message {
  id: string;
  user_id: string;
  /** 대화(세션). db/10 전에 쌓인 메시지는 마이그레이션이 "이전 대화"로 묶는다 */
  session_id?: string | null;
  role: "user" | "assistant";
  content: string;
  tool_calls: StoredToolCall[] | null;
  created_at: string;
}

/** 채팅 대화 하나. 목록은 updated_at(마지막 메시지) 최근순 */
export interface ChatSession {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  user_id: string;
  anthropic_secret_id: string | null;
  key_last4: string | null;
  chat_model: string;
  planner_model: string;
  ai_enabled: boolean;
  /** "HH:mm" */
  quiet_from: string;
  quiet_to: string;
  /** Google refresh token 이 든 Vault 행 id. 있으면 연결된 상태 (값은 클라이언트로 오지 않는다) */
  google_secret_id?: string | null;
  /** 마지막으로 Google 일정을 맞춘 시각 */
  google_synced_at?: string | null;
  /** 연결이 끊긴 이유 (권한 취소 등) */
  google_error?: string | null;
}

export const TOOL_NAMES = [
  "create_item",
  "update_item",
  "complete_item",
  "list_items",
  "schedule_prep",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

/** 오늘 화면에 그리는 한 줄 */
export interface TodayEntry {
  item: Item;
  /** habit: 오늘 체크할 시각들 */
  times: string[];
  done: boolean;
  /** habit: 오늘 포함 연속 기록 */
  streak: number;
}

export const DEFAULT_TIMEZONE = "Asia/Seoul";
export const DEFAULT_CHAT_MODEL = "claude-sonnet-5-5";
export const DEFAULT_PLANNER_MODEL = "claude-haiku-5-5";
export const CHAT_MODELS = [
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5 (기본)" },
  { id: "claude-haiku-5-5", label: "Haiku 5.5 (저렴)" },
  { id: "claude-opus-5-5", label: "Opus 5.5 (정확)" },
] as const;
