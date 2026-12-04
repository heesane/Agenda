// chat: Ted 의 한 마디를 받아 답과 제안 카드를 돌려준다.
// AI 는 DB 를 직접 고치지 않는다. 쓰기 도구는 제안(proposed)으로만 돌려주고, 저장은 클라이언트가 카드 탭으로 한다.
// list_items 같은 읽기 도구만 여기서 바로 실행한다.

import type Anthropic from "@anthropic-ai/sdk";
import { buildContextNote, mockChat, validateToolCall, type ChatTurnResult } from "../_shared/chat-core.ts";
import { chatRequest, listItemsInput, sessionTitleFrom } from "../_shared/schemas.ts";
import { addDaysToKey, dayRangeUtc, formatTime, toDateKey } from "../_shared/time.ts";
import { CHAT_SYSTEM_PROMPT, CHAT_TOOL_NAMES, READ_TOOLS, TRIP_SYSTEM_PROMPT, toolDefs } from "../_shared/tools.ts";
import type { HabitRule, Item, Message, StoredToolCall, ToolName } from "../_shared/types.ts";
import { DEFAULT_CHAT_MODEL } from "../_shared/types.ts";
import { claudeClient, isAuthError, isRateLimit, modelOptions, textOf } from "../_server/claude.ts";
import { fail, json, preflight } from "../_server/http.ts";
import { adminClient, getUserKey, requireUser } from "../_server/supabase.ts";

const HISTORY_LIMIT = 20;
const MAX_TOOL_ROUNDS = 3;
const KIND_KO = { event: "일정", task: "할 일", habit: "습관" } as const;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return fail(req, 401, "unauthorized", "로그인이 필요해요");

  const parsed = chatRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(req, 400, "bad_request", "메시지를 확인해 주세요");
  const message = parsed.data.message;
  const now = new Date();
  if (parsed.data.trip_id) return tripChat(req, admin, user.id, parsed.data.trip_id, message, now);

  // 대화: 받은 session_id 가 내 대화인지 보고, 없으면 새로 만든다 (제목은 첫 메시지)
  let sessionId = parsed.data.session_id ?? null;
  let sessionTitle: string | null = null;
  if (sessionId) {
    const { data: own } = await admin.from("chat_sessions").select("id, title").eq("id", sessionId).eq("user_id", user.id).maybeSingle();
    if (!own) return fail(req, 404, "session_not_found", "대화를 찾지 못했어요. 새 대화로 다시 보내 주세요");
    sessionTitle = (own as { title: string }).title;
  } else {
    const { data: created, error } = await admin.from("chat_sessions").insert({ user_id: user.id, title: sessionTitleFrom(message) }).select("id, title").single();
    if (error || !created) return fail(req, 500, "session_failed", "대화를 만들지 못했어요");
    sessionId = (created as { id: string }).id;
    sessionTitle = (created as { title: string }).title;
  }

  // 맥락: 습관 전부, 남은 할 일, 어제~2주 뒤 일정, 이 대화의 최근 메시지 20개
  const today = toDateKey(now);
  const from = dayRangeUtc(addDaysToKey(today, -1)).start.toISOString();
  const to = dayRangeUtc(addDaysToKey(today, 14)).end.toISOString();
  const [itemsRes, rulesRes, historyRes, settingsRes] = await Promise.all([
    admin
      .from("items")
      .select("*")
      .eq("user_id", user.id)
      .or(`kind.eq.habit,and(kind.eq.task,done_at.is.null),and(kind.eq.event,starts_at.gte."${from}",starts_at.lt."${to}")`)
      .limit(300),
    admin.from("habit_rules").select("*").eq("user_id", user.id),
    admin.from("messages").select("*").eq("user_id", user.id).eq("session_id", sessionId).order("created_at", { ascending: false }).limit(HISTORY_LIMIT),
    admin.from("user_settings").select("chat_model, ai_enabled").eq("user_id", user.id).maybeSingle(),
  ]);
  const items = (itemsRes.data ?? []) as Item[];
  const habitRules = ((rulesRes.data ?? []) as HabitRule[]).map((r) => ({ ...r, times: r.times.map((t) => t.slice(0, 5)) }));
  const history = ((historyRes.data ?? []) as Message[]).reverse();
  const ctx = { now, items, habitRules };

  await admin.from("messages").insert({ user_id: user.id, session_id: sessionId, role: "user", content: message });

  let result: ChatTurnResult;
  const key = settingsRes.data?.ai_enabled === false ? null : await getUserKey(admin, user.id);
  if (Deno.env.get("AI_MOCK") === "1") {
    result = mockChat(message, ctx);
  } else if (!key) {
    result = { reply: "AI를 쓰려면 설정에서 Claude 키를 넣어 줘. 직접 추가·체크·알림은 키 없이도 돼.", toolCalls: [], engine: "mock" };
  } else {
    try {
      result = await runClaude({ key, model: settingsRes.data?.chat_model ?? DEFAULT_CHAT_MODEL, message, history, ctx, userId: user.id, admin });
    } catch (err) {
      if (isAuthError(err)) {
        result = { reply: "키가 안 맞는 것 같아. 설정에서 Claude 키를 다시 넣어 줘.", toolCalls: [], engine: "mock" };
      } else if (isRateLimit(err)) {
        result = { reply: "지금 요청이 몰렸대. 잠깐 뒤에 다시 말해 줘.", toolCalls: [], engine: "mock" };
      } else {
        console.error("chat claude error", err instanceof Error ? err.name : "unknown");
        return fail(req, 502, "ai_error", "AI 응답을 못 받았어요. 다시 시도해 주세요");
      }
    }
  }

  const { data: saved } = await admin
    .from("messages")
    .insert({ user_id: user.id, session_id: sessionId, role: "assistant", content: result.reply, tool_calls: result.toolCalls.length ? result.toolCalls : null })
    .select("id, created_at")
    .single();

  return json(req, { ...result, messageId: saved?.id ?? null, createdAt: saved?.created_at ?? now.toISOString(), sessionId, sessionTitle });
});

interface RunArgs {
  key: string;
  model: string;
  message: string;
  history: Message[];
  ctx: { now: Date; items: Item[]; habitRules: HabitRule[] };
  userId: string;
  admin: ReturnType<typeof adminClient>;
  /** 공유 여행 모드: create_item 만, 여행 규칙을 덧붙이고, 여행 정보를 맥락에 넣는다 */
  trip?: { item: Item; note: string };
}

/**
 * 공유 여행 안에서 세부 일정 제안. 부른 사람(owner·editor)의 키로 부르고, 다른 멤버 키는 쓰지 않는다.
 * 대화 기록에 남기지 않고, 카드(create_item, parent_id = 여행)만 돌려준다. 저장은 카드를 누른 사람이 한다.
 */
async function tripChat(req: Request, admin: ReturnType<typeof adminClient>, userId: string, tripId: string, message: string, now: Date): Promise<Response> {
  const [tripRes, memberRes] = await Promise.all([
    admin.from("items").select("*").eq("id", tripId).maybeSingle(),
    admin.from("event_members").select("role").eq("event_id", tripId).eq("user_id", userId).is("removed_at", null).maybeSingle(),
  ]);
  const trip = tripRes.data as Item | null;
  const role = (memberRes.data as { role: string } | null)?.role ?? (trip?.user_id === userId ? "owner" : null);
  if (!trip || trip.parent_id || !trip.all_day || (role !== "owner" && role !== "editor")) return fail(req, 403, "forbidden", "이 공유 일정에 세부 일정을 넣을 권한이 없어요");

  const { data: children } = await admin.from("items").select("*").eq("parent_id", tripId).order("starts_at").limit(200);
  const startKey = toDateKey(new Date(trip.starts_at!));
  const endKey = toDateKey(new Date(trip.ends_at ?? trip.starts_at!));
  const lines = ((children ?? []) as Item[]).map((c) => `- ${toDateKey(new Date(c.starts_at!))} ${formatTime(c.starts_at!)} ${c.title}`);
  const note = `공유 일정: id=${trip.id} "${trip.title}", 기간 ${startKey} ~ ${endKey}\n이미 있는 세부 일정:\n${lines.join("\n") || "(없음)"}`;
  const ctx = { now, items: [] as Item[], habitRules: [] as HabitRule[] };

  const { data: settings } = await admin.from("user_settings").select("chat_model, ai_enabled").eq("user_id", userId).maybeSingle();
  const key = settings?.ai_enabled === false ? null : await getUserKey(admin, userId);
  let result: ChatTurnResult;
  if (Deno.env.get("AI_MOCK") === "1") {
    result = mockChat(message, ctx);
  } else if (!key) {
    result = { reply: "AI로 세부 일정을 짜려면 설정에서 내 Claude 키를 넣어 줘. 직접 추가는 키 없이도 돼.", toolCalls: [], engine: "mock" };
  } else {
    try {
      result = await runClaude({ key, model: settings?.chat_model ?? DEFAULT_CHAT_MODEL, message, history: [], ctx, userId, admin, trip: { item: trip, note } });
    } catch (err) {
      if (isAuthError(err)) result = { reply: "키가 안 맞는 것 같아. 설정에서 Claude 키를 다시 넣어 줘.", toolCalls: [], engine: "mock" };
      else if (isRateLimit(err)) result = { reply: "지금 요청이 몰렸대. 잠깐 뒤에 다시 말해 줘.", toolCalls: [], engine: "mock" };
      else {
        console.error("trip chat claude error", err instanceof Error ? err.name : "unknown");
        return fail(req, 502, "ai_error", "AI 응답을 못 받았어요. 다시 시도해 주세요");
      }
    }
  }

  // 카드는 이 여행의 세부 일정 만들기만 남긴다. parent_id 는 서버가 정하고, 기간 밖 날짜는 뺀다
  const toolCalls = result.toolCalls
    .filter((c) => c.name === "create_item" && c.status === "proposed")
    .map((c) => ({ ...c, input: { ...(c.input as Record<string, unknown>), kind: "event", parent_id: trip.id } }))
    .filter((c) => {
      const v = validateToolCall("create_item", c.input);
      if (!v.ok) return false;
      const day = toDateKey(new Date(String((c.input as { starts_at?: string }).starts_at)));
      return day >= startKey && day <= endKey;
    });
  return json(req, { ...result, toolCalls, messageId: null, createdAt: now.toISOString() });
}

/** 지난 대화를 텍스트로만 넘긴다. 제안 카드는 "[제안: ...] (확정됨/대기)" 한 줄로 요약한다 */
function historyToMessages(history: Message[]): Anthropic.Beta.BetaMessageParam[] {
  const out: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of history) {
    let content = m.content;
    if (m.role === "assistant" && m.tool_calls?.length) {
      const notes = m.tool_calls
        .filter((c) => c.name !== "list_items")
        .map((c) => `[제안 ${c.name} ${JSON.stringify(c.input)} → ${c.status === "applied" ? "확정됨" : c.status === "dismissed" ? "취소됨" : "대기"}]`);
      if (notes.length) content = `${content}\n${notes.join("\n")}`;
    }
    if (!content.trim()) continue;
    // 연속 같은 역할은 API 가 합쳐 주지만, 첫 메시지는 user 여야 한다
    if (out.length === 0 && m.role !== "user") continue;
    out.push({ role: m.role, content });
  }
  return out;
}

async function runClaude(args: RunArgs): Promise<ChatTurnResult> {
  const client = claudeClient(args.key);
  const tools = toolDefs(args.trip ? ["create_item"] : CHAT_TOOL_NAMES) as unknown as Anthropic.Beta.BetaTool[];
  const contextNote = args.trip ? `${buildContextNote(args.ctx)}\n${args.trip.note}` : buildContextNote(args.ctx);
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...historyToMessages(args.history),
    { role: "user", content: args.message },
    // 바뀌는 맥락(현재 시각·오늘 항목·여행)은 캐시 접두부 밖, 대화 끝 system 메시지로 둔다
    { role: "system", content: contextNote } as unknown as Anthropic.Beta.BetaMessageParam,
  ];
  const system: { type: "text"; text: string; cache_control?: { type: "ephemeral" } }[] = [{ type: "text", text: CHAT_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }];
  if (args.trip) system.push({ type: "text", text: TRIP_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } });

  const toolCalls: StoredToolCall[] = [];
  const texts: string[] = [];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await client.beta.messages.create({
      model: args.model,
      max_tokens: 4000,
      system,
      tools,
      tool_choice: { type: "auto" },
      messages,
      ...modelOptions(args.model, "chat"),
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);

    if (response.stop_reason === "refusal") {
      return { reply: "그건 내가 도와주기 어려워. 다른 걸로 말해 줄래?", toolCalls: [], engine: "claude" };
    }
    const text = textOf(response.content);
    if (text) texts.push(text);

    const uses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (uses.length === 0 || response.stop_reason !== "tool_use") break;

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    let needsAnotherRound = false;
    for (const use of uses) {
      const v = validateToolCall(use.name, use.input);
      if (!v.ok) {
        results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: `입력 오류: ${v.error}` });
        needsAnotherRound = true;
        continue;
      }
      if (READ_TOOLS.has(v.name)) {
        const listed = await executeListItems(args, v.input);
        toolCalls.push({ id: use.id, name: v.name, input: v.input, status: "executed" });
        results.push({ type: "tool_result", tool_use_id: use.id, content: listed });
        needsAnotherRound = true;
      } else {
        toolCalls.push({ id: use.id, name: v.name as ToolName, input: v.input, status: "proposed" });
        results.push({ type: "tool_result", tool_use_id: use.id, content: "제안 카드로 Ted 에게 보여 줬어. 아직 저장 전이야." });
      }
    }
    // 쓰기 도구만 있었다면 카드로 끝낸다. 읽기 결과·입력 오류가 있으면 한 번 더 돌린다.
    if (!needsAnotherRound) break;
    messages.push({ role: "assistant", content: response.content as Anthropic.Beta.BetaContentBlockParam[] });
    messages.push({ role: "user", content: results });
  }

  const reply = texts.join("\n").trim() || (toolCalls.some((c) => c.status === "proposed") ? "이렇게 해 둘까?" : "음, 다시 한 번 말해 줄래?");
  return { reply, toolCalls, engine: "claude" };
}

async function executeListItems(args: RunArgs, input: unknown): Promise<string> {
  const q = listItemsInput.parse(input);
  let query = args.admin.from("items").select("*").eq("user_id", args.userId).limit(100);
  if (q.kind) query = query.eq("kind", q.kind);
  const { data } = await query.or(
    `and(kind.eq.event,starts_at.gte."${q.from}",starts_at.lt."${q.to}"),and(kind.eq.task,due_at.gte."${q.from}",due_at.lt."${q.to}"),kind.eq.habit`,
  );
  const rows = (data ?? []) as Item[];
  if (rows.length === 0) return "해당 기간에 항목이 없어.";
  return rows
    .map((i) => {
      const when = i.starts_at ? `${toDateKey(new Date(i.starts_at))} ${formatTime(i.starts_at)}` : i.due_at ? `마감 ${toDateKey(new Date(i.due_at))}` : "";
      return `- id=${i.id} [${KIND_KO[i.kind]}] ${i.title} ${when}${i.done_at ? " (완료)" : ""}`;
    })
    .join("\n");
}
