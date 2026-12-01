// Agenda 서비스 워커: 웹 푸시 받기, 알림 누르면 앱 열기, 오프라인 안내.
// 같은 항목 알림은 tag 로 묶어 새 알림이 이전 것을 바꿔 끼운다.
const OFFLINE_URL = "/offline";
const CACHE = "agenda-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([OFFLINE_URL])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 화면 이동이 네트워크 오류로 실패하면 오프라인 안내를 보여 준다. 그 밖의 요청은 건드리지 않는다.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Agenda";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: data.url || "/today", reminderId: data.reminderId || null, itemId: data.itemId || null },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/today", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

// 앱이 "이 항목 체크됨"을 알려 주면 그 항목 알림을 지운다 (다른 기기 체크는 다음 푸시 tag 교체로 정리)
self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "dismiss-item" && msg.itemId) {
    event.waitUntil(
      self.registration.getNotifications({ tag: msg.itemId }).then((list) => list.forEach((n) => n.close())),
    );
  }
});
