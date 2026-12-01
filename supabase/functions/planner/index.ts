// planner: pg_cron 이 30분마다 부른다.
// 1) 습관의 정해진 시각 알림을 오늘·내일치만 채운다 (AI 없이, 모든 사용자).
// 2) AI 를 켠 사용자는 앞으로 48시간을 Claude 에게 보여 주고 준비 알림을 제안받는다.
//    입력이 지난번과 같으면 Claude 를 부르지 않는다. 제안은 안전장치(filterPrepCandidates)를 통과한 것만 저장한다.

import type Anthropic from "@anthropic-ai/sdk";
import { validateToolCall } from "../_shared/chat-core.ts";
import { buildFixedReminders, filterPrepCandidates, hashPlannerInput, type PrepCandidate } from "../_shared/reminders.ts";
import { formatTime, toDateKey } from "../_shared/time.ts";
import { PLANNER_SYSTEM_PROMPT, PLANNER_TOOL_NAMES, toolDefs } from "../_shared/tools.ts";
import type { HabitRule, Item, Reminder } from "../_shared/types.ts";
import { DEFAULT_PLANNER_MODEL } from "../_shared/types.ts";
import { claudeClient, modelOptions } from "../_server/claude.ts";
import { fail, isCronRequest, json } from "../_server/http.ts";
import { adminClient, getUserKey } from "../_server/supabase.ts";

Deno.serve(async (req) => {
  if (!isCronRequest(req)) return fail(req, 401, "unauthorized", "cron only");
  const admin = adminClient();
  const now = new Date();
  const horizon = new Date(now.getTime() + 48 * 3600_000);
  const summary = { users: 0, habitReminders: 0, prepAccepted: 0, prepRejected: 0, skippedSameInput: 0 };

  const { data: users } = await admin.from("user_settings").select("user_id, ai_enabled, planner_model, quiet_from, quiet_to, planner_input_hash");
  for (const s of users ?? []) {
    summary.users++;
    const userId = s.user_id as string;

    const [itemsRes, rulesRes, remindersRes, checkinsRes] = await Promise.all([
      admin
        .from("items")
        .select("*")
        .eq("user_id", userId)
        .or(`kind.eq.habit,and(kind.eq.task,done_at.is.null),and(kind.eq.event,starts_at.gte."${now.toISOString()}",starts_at.lt."${horizon.toISOString()}")`),
      admin.from("habit_rules").select("*").eq("user_id", userId),
      admin.from("reminders").select("item_id, fire_at, body, kind, status").eq("user_id", userId).gte("fire_at", now.toISOString()).neq("status", "dismissed"),
      admin.from("checkins").select("item_id, date").eq("user_id", userId).gte("date", toDateKey(new Date(now.getTime() - 7 * 86400_000))),
    ]);
    const items = (itemsRes.data ?? []) as Item[];
    const rules = new Map(((rulesRes.data ?? []) as HabitRule[]).map((r) => [r.item_id, { ...r, times: r.times.map((t) => t.slice(0, 5)) }]));
    const reminders = (remindersRes.data ?? []) as Pick<Reminder, "item_id" | "fire_at" | "body" | "kind" | "status">[];

    // 1) 습관 알림 채우기 (같은 항목·시각·종류는 유니크 인덱스로 무시)
    const habitRows = items
      .filter((i) => i.kind === "habit" && rules.has(i.id))
      .flatMap((i) => buildFixedReminders(i, rules.get(i.id)!, { now }))
      .map((r) => ({ ...r, user_id: userId }));
    if (habitRows.length) {
      const { count } = await admin.from("reminders").upsert(habitRows, { onConflict: "item_id,fire_at,kind", ignoreDuplicates: true, count: "exact" });
      summary.habitReminders += count ?? 0;
    }

    // 2) 준비 알림
    if (!s.ai_enabled) continue;
    const key = await getUserKey(admin, userId);
    if (!key) continue;

    const payload = {
      items: items.map((i) => ({ id: i.id, kind: i.kind, title: i.title, starts_at: i.starts_at, due_at: i.due_at, done: !!i.done_at, rule: rules.get(i.id) ?? null })),
      checkins: checkinsRes.data ?? [],
      prep: reminders.filter((r) => r.kind === "prep").map((r) => [r.item_id, r.fire_at, r.body]),
      // 30분 단위로 반올림해 같은 입력이면 해시도 같게 한다
      slot: Math.floor(now.getTime() / (6 * 3600_000)),
    };
    const hash = await hashPlannerInput(payload);
    if (hash === s.planner_input_hash) {
      summary.skippedSameInput++;
      continue;
    }

    try {
      const candidates = await askClaude(key, (s.planner_model as string) || DEFAULT_PLANNER_MODEL, now, payload);
      const { accepted, rejected } = filterPrepCandidates(candidates, {
        now,
        quietFrom: String(s.quiet_from).slice(0, 5),
        quietTo: String(s.quiet_to).slice(0, 5),
        existing: reminders.filter((r) => r.kind === "prep"),
        itemIds: new Set(items.map((i) => i.id)),
      });
      if (accepted.length) {
        await admin.from("reminders").insert(
          accepted.map((c) => ({ user_id: userId, item_id: c.item_id ?? null, kind: "prep", created_by: "ai", body: c.body, fire_at: c.fire_at })),
        );
      }
      summary.prepAccepted += accepted.length;
      summary.prepRejected += rejected.length;
      await admin.from("user_settings").update({ planner_input_hash: hash }).eq("user_id", userId);
    } catch (err) {
      console.error("planner claude error", err instanceof Error ? err.name : "unknown");
    }
  }
  return json(req, summary);
});

async function askClaude(key: string, model: string, now: Date, payload: unknown): Promise<PrepCandidate[]> {
  const client = claudeClient(key);
  const response = await client.beta.messages.create({
    model,
    max_tokens: 2000,
    system: [{ type: "text", text: PLANNER_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    tools: toolDefs(PLANNER_TOOL_NAMES) as unknown as Anthropic.Beta.BetaTool[],
    tool_choice: { type: "auto" },
    messages: [
      {
        role: "user",
        content: `현재 시각: ${toDateKey(now)} ${formatTime(now.toISOString())} (Asia/Seoul)\n앞으로 48시간 데이터:\n${JSON.stringify(payload)}`,
      },
    ],
    ...modelOptions(model, "planner"),
  } as Anthropic.Beta.MessageCreateParamsNonStreaming);

  const out: PrepCandidate[] = [];
  for (const block of response.content) {
    if (block.type !== "tool_use") continue;
    const v = validateToolCall(block.name, block.input);
    if (v.ok && v.name === "schedule_prep") out.push(v.input as PrepCandidate);
  }
  return out;
}
