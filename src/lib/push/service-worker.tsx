"use client";
import { useEffect } from "react";
import { isTauri } from "../tauri/env";

/** 서비스 워커 등록. Tauri 안에서는 로컬 알림을 쓰므로 등록하지 않는다 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || isTauri()) return;
    if (process.env.NODE_ENV !== "production" && !process.env.NEXT_PUBLIC_SW_IN_DEV) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // 등록 실패해도 앱은 돈다. 알림만 안 온다.
    });
  }, []);
  return null;
}

/** 체크한 항목의 알림을 이 기기에서 지운다 */
export async function dismissItemNotifications(itemId: string) {
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  reg?.active?.postMessage({ type: "dismiss-item", itemId });
}
