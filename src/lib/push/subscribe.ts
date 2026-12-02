"use client";
// 웹 푸시 구독. iPhone 은 iOS 16.4 이상에서 "홈 화면에 추가"한 앱 안에서, 버튼을 눌러야만 권한을 받을 수 있다.
import { env } from "../env";

export type PushSupport =
  | { ok: true }
  | { ok: false; reason: "no-sw" | "no-push" | "ios-not-installed" | "no-vapid" | "insecure" };

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return { ok: false, reason: "no-sw" };
  if (!window.isSecureContext) return { ok: false, reason: "insecure" };
  if (!("serviceWorker" in navigator)) return { ok: false, reason: "no-sw" };
  if (isIos() && !isStandalone()) return { ok: false, reason: "ios-not-installed" };
  if (!("PushManager" in window)) return { ok: false, reason: "no-push" };
  if (!env.vapidPublicKey) return { ok: false, reason: "no-vapid" };
  return { ok: true };
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** 반드시 버튼 클릭 핸들러 안에서 부른다 */
export async function subscribeToPush(): Promise<PushSubscriptionJSON> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("알림 권한이 거부됐어요. 브라우저 설정에서 켜 주세요.");
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(env.vapidPublicKey) }));
  return sub.toJSON();
}

/** 이 브라우저가 지금 웹 푸시를 받는 중인지: 권한이 있고 구독이 살아 있으면 그 구독 */
export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (pushSupport().ok !== true || Notification.permission !== "granted") return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** 서버 없이 이 기기에서 알림이 뜨는지만 확인 (데모·M0 점검용) */
export async function showLocalTestNotification(body: string) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("알림 권한이 없어요");
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) await reg.showNotification("Agenda 테스트", { body, tag: "agenda-test" });
  else new Notification("Agenda 테스트", { body, tag: "agenda-test" });
}
