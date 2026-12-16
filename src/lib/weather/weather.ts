// 나리 하늘에 쓰는 지금 날씨. 설정에서 켠 사람만 받는다 (처음엔 꺼짐).
// 위치는 소수 첫째 자리(약 10km)로 뭉개서 브라우저가 Open-Meteo 에 바로 묻는다. 서버에도 DB 에도 남기지 않는다.
// 30분 동안은 이 기기에 저장한 값을 다시 쓴다. 권한이 없거나 실패하면 날씨 없이 시간만 보여 준다.
import { useEffect, useState, useSyncExternalStore } from "react";

export type NariWeather = "clear" | "cloudy" | "rain" | "snow";

const PREF_KEY = "agenda:weather-on";
const CACHE_KEY = "agenda:weather";
const EVENT = "agenda:weather-change";
const TTL = 30 * 60_000;

/** WMO 날씨 코드(Open-Meteo weather_code)를 나리 날씨 네 가지로 */
export function weatherFromCode(code: number): NariWeather {
  if (code === 0 || code === 1) return "clear";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return "rain";
  return "cloudy";
}

export function isWeatherOn(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === "on";
  } catch {
    return false;
  }
}

export function setWeatherOn(on: boolean) {
  try {
    localStorage.setItem(PREF_KEY, on ? "on" : "off");
    if (!on) localStorage.removeItem(CACHE_KEY);
  } catch {
    // 저장이 막힌 창이면 이번 실행 동안만 반영된다
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useWeatherOn(): boolean {
  return useSyncExternalStore(subscribe, isWeatherOn, () => false);
}

/** 위치 권한을 묻고 대략의 좌표를 받는다. 거절·실패면 null */
export function roughPosition(): Promise<{ lat: number; lon: number } | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Math.round(p.coords.latitude * 10) / 10, lon: Math.round(p.coords.longitude * 10) / 10 }),
      () => resolve(null),
      { enableHighAccuracy: false, maximumAge: 60 * 60_000, timeout: 15_000 },
    );
  });
}

function readCache(): NariWeather | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { at, kind } = JSON.parse(raw) as { at: number; kind: NariWeather };
    return Date.now() - at < TTL ? kind : null;
  } catch {
    return null;
  }
}

let inflight: Promise<NariWeather | null> | null = null;

/** 저장한 값이 30분 안이면 그대로, 아니면 새로 받는다. 여러 나리가 동시에 불러도 한 번만 묻는다 */
export function loadWeather(): Promise<NariWeather | null> {
  const cached = readCache();
  if (cached) return Promise.resolve(cached);
  inflight ??= (async () => {
    try {
      const pos = await roughPosition();
      if (!pos) return null;
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pos.lat}&longitude=${pos.lon}&current=weather_code`);
      if (!res.ok) return null;
      const body = (await res.json()) as { current?: { weather_code?: number } };
      const code = body.current?.weather_code;
      if (typeof code !== "number") return null;
      const kind = weatherFromCode(code);
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), kind }));
      return kind;
    } catch {
      return null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** 켜져 있으면 지금 날씨, 아니면 null. 30분마다 다시 본다 */
export function useNariWeather(enabled = true): NariWeather | null {
  const on = useWeatherOn() && enabled;
  const [kind, setKind] = useState<NariWeather | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const run = () => void loadWeather().then((k) => alive && setKind(k));
    run();
    const id = setInterval(run, TTL);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [on]);
  return on ? kind : null;
}
