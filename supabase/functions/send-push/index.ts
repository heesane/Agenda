// send-push: pg_cron 이 매 분 부른다. 시각이 된 알림을 그 사용자의 모든 웹 푸시 기기로 보낸다.
// 데스크톱 앱은 푸시 대신 Realtime 으로 같은 큐를 보고 로컬 알림을 띄우므로 여기서는 기록만 바꾼다.
// 같은 항목의 알림은 tag 로 묶여, 새 알림이 오면 이전 것을 바꿔 끼운다.

// web-push 4 는 ESM 이고 default export 가 없다 (Supabase edge-runtime 에서 default import 는 부팅 실패)
import * as webpush from "web-push";
import type { Device, Reminder } from "../_shared/types.ts";
import { fail, isCronRequest, json } from "../_server/http.ts";
import { adminClient } from "../_server/supabase.ts";

const MAX_ATTEMPTS = 3;

Deno.serve(async (req) => {
  if (!isCronRequest(req)) return fail(req, 401, "unauthorized", "cron only");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com";
  if (!publicKey || !privateKey) return fail(req, 500, "not_configured", "VAPID 키가 없어요");
  webpush.setVapidDetails(subject, publicKey, privateKey);

  const admin = adminClient();
  const { data: due, error } = await admin.rpc("claim_due_reminders", { p_limit: 100 });
  if (error) return fail(req, 500, "claim_failed", "알림 큐를 못 읽었어요");
  const reminders = (due ?? []) as (Reminder & { attempts: number })[];
  const summary = { claimed: reminders.length, sent: 0, failed: 0, removedDevices: 0 };

  const devicesByUser = new Map<string, Device[]>();
  for (const userId of new Set(reminders.map((r) => r.user_id))) {
    const { data } = await admin.from("devices").select("*").eq("user_id", userId).not("push_endpoint", "is", null);
    devicesByUser.set(userId, (data ?? []) as Device[]);
  }

  for (const r of reminders) {
    const devices = devicesByUser.get(r.user_id) ?? [];
    const payload = JSON.stringify({
      title: r.kind === "prep" ? "Agenda · 미리 알림" : "Agenda",
      body: r.body,
      tag: r.item_id ?? r.id,
      reminderId: r.id,
      itemId: r.item_id,
      url: "/today",
    });
    let delivered = devices.length === 0; // 웹 기기가 없으면 데스크톱(Realtime)만 쓰는 것으로 보고 보낸 처리
    let lastError: string | null = null;
    for (const d of devices) {
      try {
        await webpush.sendNotification({ endpoint: d.push_endpoint!, keys: { p256dh: d.p256dh!, auth: d.auth! } }, payload, { TTL: 3600, urgency: "high", topic: (r.item_id ?? r.id).replace(/-/g, "").slice(0, 32) });
        delivered = true;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await admin.from("devices").delete().eq("id", d.id);
          summary.removedDevices++;
        } else {
          lastError = `push ${status ?? "error"}`;
        }
      }
    }
    if (delivered) {
      await admin.from("reminders").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null }).eq("id", r.id);
      summary.sent++;
    } else {
      const giveUp = r.attempts >= MAX_ATTEMPTS;
      await admin.from("reminders").update({ status: giveUp ? "failed" : "pending", last_error: lastError }).eq("id", r.id);
      summary.failed++;
    }
  }
  return json(req, summary);
});
