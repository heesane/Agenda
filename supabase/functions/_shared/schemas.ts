// 입력 검증. 클라이언트와 Edge Functions 가 같은 스키마를 쓴다.
// AI 도구 호출 결과도 사용자 입력과 똑같이 여기서 검증한다.

import { z } from "zod";
import { isValidRRule } from "./recurrence.ts";
import { ITEM_KINDS } from "./types.ts";

export const TITLE_MAX = 200;
export const NOTES_MAX = 2000;
export const MESSAGE_MAX = 4000;

const isoDateTime = z.iso.datetime({ offset: true });
const timeHHmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:mm 형식");
const dateKey = z.iso.date();
const rrule = z.string().max(200).refine(isValidRRule, "지원하지 않는 반복 규칙");

export const itemKindSchema = z.enum(ITEM_KINDS);

/** create_item 도구 입력 = 직접 추가 폼 입력 */
export const createItemInput = z
  .object({
    kind: itemKindSchema,
    title: z.string().trim().min(1).max(TITLE_MAX),
    notes: z.string().max(NOTES_MAX).optional(),
    starts_at: isoDateTime.optional(),
    ends_at: isoDateTime.optional(),
    due_at: isoDateTime.optional(),
    all_day: z.boolean().optional(),
    rrule: rrule.optional(),
    times: z.array(timeHHmm).max(6).optional(),
    remind_before_min: z.number().int().min(0).max(7 * 24 * 60).optional(),
    /** 공유 일정 안의 세부 일정이면 그 공유 일정(부모) id */
    parent_id: z.uuid().optional(),
    /** AI 제안 카드 전용: 영업시간처럼 확실하지 않은 정보가 들어 있으면 true ("확인 필요" 표시). 저장하지 않는다 */
    needs_check: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "event" && !v.starts_at) {
      ctx.addIssue({ code: "custom", path: ["starts_at"], message: "일정은 시작 시각이 필요해요" });
    }
    if (v.kind === "event" && v.starts_at && v.ends_at && v.ends_at < v.starts_at) {
      ctx.addIssue({ code: "custom", path: ["ends_at"], message: "끝 시각이 시작보다 빨라요" });
    }
    if (v.parent_id && v.kind !== "event") {
      ctx.addIssue({ code: "custom", path: ["kind"], message: "공유 일정 안에는 일정만 넣을 수 있어요" });
    }
    if (v.kind === "habit" && !v.times?.length) {
      ctx.addIssue({ code: "custom", path: ["times"], message: "습관은 체크 시각이 하나 이상 필요해요" });
    }
  });
export type CreateItemInput = z.infer<typeof createItemInput>;

export const updateItemInput = z.object({
  id: z.string().min(1),
  kind: itemKindSchema.optional(),
  title: z.string().trim().min(1).max(TITLE_MAX).optional(),
  notes: z.string().max(NOTES_MAX).nullable().optional(),
  starts_at: isoDateTime.nullable().optional(),
  ends_at: isoDateTime.nullable().optional(),
  due_at: isoDateTime.nullable().optional(),
  all_day: z.boolean().optional(),
  rrule: rrule.optional(),
  times: z.array(timeHHmm).min(1).max(6).optional(),
});
export type UpdateItemInput = z.infer<typeof updateItemInput>;

export const completeItemInput = z.object({
  id: z.string().min(1),
  /** habit 이면 체크할 날짜. 없으면 오늘 */
  date: dateKey.optional(),
});
export type CompleteItemInput = z.infer<typeof completeItemInput>;

export const listItemsInput = z.object({
  from: isoDateTime,
  to: isoDateTime,
  kind: itemKindSchema.optional(),
});
export type ListItemsInput = z.infer<typeof listItemsInput>;

export const schedulePrepInput = z.object({
  item_id: z.string().min(1).optional(),
  body: z.string().trim().min(1).max(140),
  fire_at: isoDateTime,
});
export type SchedulePrepInput = z.infer<typeof schedulePrepInput>;

export const TOOL_INPUT_SCHEMAS = {
  create_item: createItemInput,
  update_item: updateItemInput,
  complete_item: completeItemInput,
  list_items: listItemsInput,
  schedule_prep: schedulePrepInput,
} as const;

/** 채팅 요청 본문 */
export const chatRequest = z.object({
  message: z.string().trim().min(1).max(MESSAGE_MAX),
  /** 공유 일정 화면에서 부르면 그 공유 일정 id. 세부 일정 제안만 하고 대화 기록에 남기지 않는다 */
  trip_id: z.uuid().optional(),
  /** 이어 갈 대화. 없으면 새 대화를 만들고 첫 메시지로 제목을 붙인다 */
  session_id: z.uuid().optional(),
});

/** 대화 제목: 첫 메시지 한 줄을 40자까지. 줄바꿈·여러 칸 띄어쓰기는 하나로 */
export function sessionTitleFrom(message: string): string {
  const line = message.replace(/\s+/g, " ").trim();
  return (line.length > 40 ? `${line.slice(0, 40)}…` : line) || "새 대화";
}

export const settingsInput = z.object({
  chat_model: z.string().min(1).max(64),
  planner_model: z.string().min(1).max(64),
  ai_enabled: z.boolean(),
  quiet_from: timeHHmm,
  quiet_to: timeHHmm,
});
export type SettingsInput = z.infer<typeof settingsInput>;

// gcal-sync 를 사용자가 부를 때. refresh token 은 /auth/callback 서버 라우트만 보낸다 (브라우저 JS 를 거치지 않음)
export const gcalSyncRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("connect"), refresh_token: z.string().min(10).max(2048) }),
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("disconnect") }),
  // 앱에서 Google 일정을 고치고 지운다 (calendar.events 권한). 반복 일정은 그 회차만
  z.object({
    action: z.literal("update"),
    item_id: z.uuid(),
    title: z.string().trim().min(1).max(TITLE_MAX),
    notes: z.string().max(NOTES_MAX).nullable(),
    starts_at: isoDateTime,
    ends_at: isoDateTime.nullable(),
    all_day: z.boolean(),
  }),
  z.object({ action: z.literal("delete"), item_id: z.uuid() }),
  // 나날에서 만든 일정을 Google 에도 만든다. 성공하면 그 항목이 Google 일정(source='gcal')이 된다
  z.object({ action: z.literal("create"), item_id: z.uuid() }),
]);

export const saveKeyRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), key: z.string().trim().regex(/^sk-ant-[A-Za-z0-9_-]{20,}$/, "sk-ant- 로 시작하는 키") }),
  z.object({ action: z.literal("delete") }),
]);

// 회원 탈퇴. 실수로 누르지 않게 화면에서 "탈퇴"를 직접 적은 경우만 받는다
export const DELETE_ACCOUNT_WORD = "탈퇴";
export const deleteAccountRequest = z.object({ confirm: z.literal(DELETE_ACCOUNT_WORD) });

export const pushSubscriptionInput = z.object({
  endpoint: z.url().refine((u) => u.startsWith("https://"), "https 만"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});
