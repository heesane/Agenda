// 데스크톱 앱에서 "이 기기 알림"을 켰는지. 이 기기(로컬)에만 둔다. 처음엔 켜진 것으로 본다.
// 실제로 뜨려면 OS 알림 권한도 있어야 한다 (설정 화면이 둘 다 본다).
const KEY = "agenda:desktop-notify";
const EVENT = "agenda:desktop-notify-change";

export function isDesktopNotifyOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setDesktopNotifyOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // 저장이 막힌 창이면 이번 실행 동안만 반영된다
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeDesktopNotify(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
