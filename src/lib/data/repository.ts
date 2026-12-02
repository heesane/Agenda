// 화면은 이 인터페이스만 안다. 구현은 로컬 데모(localStorage)와 Supabase 두 가지.
import type { ChatTurnResult } from "@shared/chat-core.ts";
import type { ImportResult } from "../gcal/types";
import type { CreateItemInput, SettingsInput, UpdateItemInput } from "@shared/schemas.ts";
import type { Checkin, HabitRule, Item, ItemSource, Message, Reminder, StoredToolCall, UserSettings } from "@shared/types.ts";

export interface Snapshot {
  items: Item[];
  habitRules: HabitRule[];
  /** 최근 체크 (연속 기록 계산용) */
  checkins: Checkin[];
  /** 어제 이후 알림 */
  reminders: Reminder[];
}

export interface ChatResponse extends ChatTurnResult {
  messageId: string | null;
  createdAt: string;
}

export type RepoMode = "local" | "supabase";

export interface Repository {
  readonly mode: RepoMode;
  loadSnapshot(): Promise<Snapshot>;
  createItem(input: CreateItemInput, source: ItemSource): Promise<Item>;
  updateItem(input: UpdateItemInput): Promise<Item>;
  deleteItem(id: string): Promise<void>;
  setTaskDone(id: string, done: boolean): Promise<void>;
  setCheckin(itemId: string, date: string, done: boolean): Promise<void>;
  dismissReminder(id: string): Promise<void>;

  listMessages(limit?: number): Promise<Message[]>;
  sendChat(message: string, snapshot: Snapshot): Promise<ChatResponse>;
  setToolCallStatus(messageId: string, callId: string, status: StoredToolCall["status"]): Promise<void>;
  clearMessages(): Promise<void>;

  getSettings(): Promise<UserSettings>;
  saveSettings(input: SettingsInput): Promise<UserSettings>;
  saveApiKey(key: string): Promise<{ last4: string }>;
  deleteApiKey(): Promise<void>;

  registerPushDevice(sub: PushSubscriptionJSON, platform: "web" | "windows" | "mac"): Promise<void>;
  /** 이 기기의 웹 푸시 구독을 서버에서 지운다 (끄기) */
  unregisterPushDevice(endpoint: string): Promise<void>;

  /**
   * Google Calendar 일정을 지금 맞춘다 (단방향 읽기, source='gcal').
   * Supabase 는 서버 gcal-sync 가 5분마다도 돌린다. 연결 전이면 RepoError("not_connected"/"revoked")
   */
  syncGoogle(): Promise<ImportResult>;
  /** Google 연결을 끊는다. 가져온 일정은 남는다 */
  disconnectGoogle(): Promise<void>;

  /** 다른 기기·탭의 변경을 받는다. 해제 함수를 돌려준다 */
  subscribe(onChange: (table: string) => void): () => void;
}

export class RepoError extends Error {
  constructor(
    message: string,
    readonly code: string = "unknown",
  ) {
    super(message);
  }
}

/** save-key 함수가 돌려준 에러 코드를 화면 문구로 바꾼다. 코드를 모르면 상태 코드로 짐작한다 */
export function keyError(status: number | undefined, code: string | undefined): RepoError {
  switch (code) {
    case "bad_request":
      return new RepoError("키 형식이 달라요. sk-ant- 로 시작하는 키를 그대로 붙여 넣어 주세요", "bad_request");
    case "invalid_key":
      return new RepoError("키가 만료됐거나 지워졌어요. Anthropic Console 에서 새 키를 받아 주세요", "invalid_key");
    case "verify_failed":
      return new RepoError("지금은 키를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요", "verify_failed");
    case "unauthorized":
      return new RepoError("로그인이 풀렸어요. 다시 로그인해 주세요", "unauthorized");
  }
  if (status === 400) return new RepoError("키가 유효하지 않아요", "invalid_key");
  return new RepoError("키를 저장하지 못했어요", "save_failed");
}
