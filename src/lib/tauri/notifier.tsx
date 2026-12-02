"use client";
// 데스크톱 앱(Tauri) 알림. 웹 푸시 대신 알림 큐(reminders)를 보고 있다가 시각이 되면 OS 알림을 띄운다.
// 큐는 Realtime 으로 갱신되므로, 다른 기기에서 체크해 dismissed 가 되면 예약도 같이 빠진다.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useNow, useSnapshot } from "../data/hooks";
import { isTauri } from "./env";
import { isDesktopNotifyOn, subscribeDesktopNotify } from "./notify-pref";

const FIRED_KEY = "agenda:desktop-fired";
const LOOKAHEAD_MS = 6 * 3600_000;
/** 앱이 잠깐 꺼져 있었을 때 놓친 알림은 10분 안 것까지만 늦게라도 띄운다 */
const LATE_GRACE_MS = 10 * 60_000;

function loadFired(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FIRED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function saveFired(set: Set<string>) {
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify([...set].slice(-500)));
  } catch {
    // 무시
  }
}

async function notify(title: string, body: string) {
  const mod = await import("@tauri-apps/plugin-notification");
  let granted = await mod.isPermissionGranted();
  if (!granted) granted = (await mod.requestPermission()) === "granted";
  if (granted) mod.sendNotification({ title, body });
}

export function DesktopNotifier() {
  const notifyOn = useSyncExternalStore(subscribeDesktopNotify, isDesktopNotifyOn, () => false);
  // 설정에서 끄면 예약을 다 지우고 새로 잡지 않는다
  const enabled = typeof window !== "undefined" && isTauri() && notifyOn;
  const { snapshot } = useSnapshot();
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // 6시간 밖 알림도 때가 되면 예약되도록 5분마다 다시 훑는다
  const tick = useNow(5 * 60_000);

  useEffect(() => {
    if (!enabled) {
      for (const t of timers.current.values()) clearTimeout(t);
      timers.current.clear();
      return;
    }
    const fired = loadFired();
    const now = Date.now();
    const wanted = new Set<string>();

    for (const r of snapshot.reminders) {
      if (r.status !== "pending" || fired.has(r.id)) continue;
      const delay = new Date(r.fire_at).getTime() - now;
      if (delay > LOOKAHEAD_MS || delay < -LATE_GRACE_MS) continue;
      wanted.add(r.id);
      if (timers.current.has(r.id)) continue;
      const timer = setTimeout(() => {
        timers.current.delete(r.id);
        const f = loadFired();
        if (f.has(r.id)) return;
        f.add(r.id);
        saveFired(f);
        void notify(r.kind === "prep" ? "Agenda · 미리 알림" : "Agenda", r.body);
      }, Math.max(0, delay));
      timers.current.set(r.id, timer);
    }
    // 큐에서 빠진(체크·취소된) 알림의 예약은 지운다
    for (const [id, timer] of timers.current) {
      if (!wanted.has(id)) {
        clearTimeout(timer);
        timers.current.delete(id);
      }
    }
  }, [enabled, snapshot.reminders, tick]);

  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const t of map.values()) clearTimeout(t);
      map.clear();
    };
  }, []);

  return null;
}
