// 화면은 이 인터페이스만 안다. 구현은 로컬 데모(localStorage)와 Supabase 두 가지.
import type { ChatTurnResult } from "@shared/chat-core.ts";
import type { ImportResult } from "../gcal/types";
import type { CreateItemInput, SettingsInput, UpdateItemInput } from "@shared/schemas.ts";
import type { ChatSession, Checkin, HabitRule, Item, ItemLock, ItemSource, Message, Reminder, StoredToolCall, TripMember, UserSettings } from "@shared/types.ts";

export interface Snapshot {
  items: Item[];
  habitRules: HabitRule[];
  /** 최근 체크 (연속 기록 계산용) */
  checkins: Checkin[];
  /** 어제 이후 알림 */
  reminders: Reminder[];
  /** 로그인한 사람 (데모 모드는 "local") */
  userId: string | null;
  /** 내가 속한 공유 일정들의 멤버 (나 포함, 내보낸 사람 빼고) */
  members: TripMember[];
  /** 내가 볼 수 있는 공유 일정의 편집 잠금 (만료된 것도 섞여 올 수 있다) */
  locks: ItemLock[];
}

/** 공유 일정 화면에서 지금 같이 보고 있는 사람 (Realtime Presence) */
export interface TripPresence {
  user_id: string;
  name: string;
  /** 고치는 중인 세부 일정 id */
  editing_event_id: string | null;
}

/** 공유 일정 화면에서 다른 사람의 마우스 위치 (Realtime Broadcast). x 는 본문 폭 대비 0~1, y 는 본문 위에서부터 px */
export interface TripCursor {
  user_id: string;
  name: string;
  /** null 이면 화면 밖으로 나갔다 */
  pos: { x: number; y: number } | null;
}

export interface TripChannel {
  /** 내가 고치는 세부 일정을 알린다 (null = 안 고침) */
  setEditing(itemId: string | null): void;
  /** 내 마우스 위치를 알린다 (null = 본문 밖). 저장하지 않고 지금 보고 있는 사람에게만 간다 */
  sendCursor(pos: { x: number; y: number } | null): void;
  close(): void;
}

export interface ChatResponse extends ChatTurnResult {
  messageId: string | null;
  createdAt: string;
  /** 이 답이 들어간 대화. 새 대화로 보냈으면 방금 만든 대화 */
  sessionId: string | null;
  sessionTitle?: string | null;
}

export type RepoMode = "local" | "supabase";

/** 내가 만들었고 다른 멤버가 남아 있는 공유 일정. 탈퇴하면 같이 지워져서 미리 경고한다 */
export interface OwnedSharedTrip {
  id: string;
  title: string;
  /** 나를 뺀 멤버 수 */
  memberCount: number;
}

export interface Repository {
  readonly mode: RepoMode;
  loadSnapshot(): Promise<Snapshot>;
  /**
   * Google 을 연결했으면 일정(공유 일정 제외)은 Google Calendar 에도 만들고, 돌려주는 항목은 Google 일정(source='gcal')이다.
   * opts.google=false 면 나날에만 둔다. Google 쪽만 실패하면 나날에는 저장한 채 GoogleCopyError 를 던진다
   */
  createItem(input: CreateItemInput, source: ItemSource, opts?: { google?: boolean }): Promise<Item>;
  /** expectedVersion 을 주면 그 버전일 때만 저장하고, 아니면 VersionConflictError (최신 내용 포함) */
  updateItem(input: UpdateItemInput, opts?: { expectedVersion?: number }): Promise<Item>;
  deleteItem(id: string): Promise<void>;
  setTaskDone(id: string, done: boolean): Promise<void>;
  setCheckin(itemId: string, date: string, done: boolean): Promise<void>;
  dismissReminder(id: string): Promise<void>;

  /** 채팅 대화 목록. 마지막 메시지 최근순 */
  listSessions(): Promise<ChatSession[]>;
  /** 그 대화의 메시지 (오래된 것부터) */
  listMessages(sessionId: string, limit?: number): Promise<Message[]>;
  /** sessionId 가 없으면 새 대화를 만들고 첫 메시지로 제목을 붙인다. 돌려준 sessionId 로 이어 간다 */
  sendChat(message: string, snapshot: Snapshot, sessionId?: string | null): Promise<ChatResponse>;
  setToolCallStatus(messageId: string, callId: string, status: StoredToolCall["status"]): Promise<void>;
  renameSession(sessionId: string, title: string): Promise<void>;
  /** 대화와 그 안의 메시지를 지운다. 대화로 만든 일정·할 일은 남는다 */
  deleteSession(sessionId: string): Promise<void>;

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

  // ── 공유 일정 (db/08). 메서드 이름의 Trip 은 DB 함수 이름(share_trip 등)을 따른다 ──
  /** 공유 링크 코드. rotate 면 예전 링크를 무효로 하고 새로 만든다. 만든 사람만 */
  shareTrip(tripId: string, rotate?: boolean): Promise<string>;
  /** 링크로 참가. 잘못되거나 무효가 된 링크면 null */
  joinTrip(code: string): Promise<string | null>;
  setTripMember(tripId: string, userId: string, role: "editor" | "viewer" | "removed"): Promise<void>;
  leaveTrip(tripId: string): Promise<void>;
  /** 편집 잠금 얻기·연장. 돌려준 잠금의 user_id 가 내가 아니면 다른 사람이 잡고 있는 것 */
  acquireLock(itemId: string): Promise<ItemLock>;
  releaseLock(itemId: string): Promise<void>;
  /** 공유 일정 화면 Presence 채널. onPresence 는 나를 뺀 사람들로 불린다 */
  openTripChannel(
    tripId: string,
    me: { userId: string; name: string },
    onPresence: (people: TripPresence[]) => void,
    onCursor?: (cursor: TripCursor) => void,
  ): TripChannel;
  /** 공유 일정 안에서 AI 에게 세부 일정을 부탁한다. 대화 기록에 남기지 않고 카드만 돌려준다 */
  sendTripChat(tripId: string, message: string): Promise<ChatTurnResult>;

  // ── 계정 (db/09) ──
  /** 탈퇴 전 경고용: 내가 만들었고 다른 멤버가 있는 공유 일정 */
  ownedSharedTrips(): Promise<OwnedSharedTrip[]>;
  /** 회원 탈퇴. 계정과 모든 데이터를 지운다. 되돌릴 수 없다 */
  deleteAccount(): Promise<void>;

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

/** 저장하려는데 그사이 다른 사람이 먼저 고쳤다. latest 는 지금 DB 에 있는 내용 (지워졌으면 null) */
export class VersionConflictError extends RepoError {
  constructor(
    readonly latest: Item | null,
    message = latest ? "다른 사람이 먼저 고쳤어요" : "다른 사람이 이 일정을 지웠어요",
  ) {
    super(message, "version_conflict");
  }
}

/** save-key 함수가 돌려준 에러 코드를 화면 문구로 바꾼다. 코드를 모르면 상태 코드로 짐작한다 */
export function keyError(status: number | undefined, code: string | undefined): RepoError {
  switch (code) {
    case "bad_request":
      return new RepoError("키 형식이 달라요. sk-ant- 로 시작하는 키를 그대로 붙여 넣어 주세요", "bad_request");
    case "invalid_key":
      return new RepoError("키가 만료됐거나 지워졌어요. Anthropic Console에서 새 키를 받아 주세요", "invalid_key");
    case "verify_failed":
      return new RepoError("지금은 키를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요", "verify_failed");
    case "unauthorized":
      return new RepoError("로그인이 풀렸어요. 다시 로그인해 주세요", "unauthorized");
  }
  if (status === 400) return new RepoError("키가 유효하지 않아요", "invalid_key");
  return new RepoError("키를 저장하지 못했어요", "save_failed");
}

/** 나날에는 저장했는데 Google Calendar 에 넣지 못했다. item 은 나날에 저장된 항목 */
export class GoogleCopyError extends RepoError {
  constructor(
    readonly item: Item,
    message: string,
    code: string,
  ) {
    super(message, code);
  }
}
