"use client";
// Cloudflare Turnstile. 사이트 키(NEXT_PUBLIC_TURNSTILE_SITE_KEY)가 없으면 아무것도 그리지 않고 토큰도 없다.
// 평소엔 보이지 않다가 Cloudflare 가 사람인지 더 확인해야 할 때만 체크 상자가 뜬다 (appearance: interaction-only).
// 토큰은 한 번만 쓸 수 있으니 보낸 뒤엔 reset() 으로 새로 받는다.
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { env } from "@/lib/env";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** 체크 상자가 떠서 사람이 눌러야 할 수도 있으니 넉넉히 기다린다 */
const TOKEN_WAIT_MS = 60_000;

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    script.onerror = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error("turnstile"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export const isCaptchaEnabled = Boolean(env.turnstileSiteKey);

export interface CaptchaHandle {
  /** 토큰을 받을 때까지 기다린다. 캡차를 안 쓰거나 실패하면 undefined */
  getToken(): Promise<string | undefined>;
  /** 토큰을 한 번 쓴 뒤 새로 받는다 */
  reset(): void;
}

export function Captcha({ ref }: { ref: Ref<CaptchaHandle> }) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const failed = useRef(false);
  const waiters = useRef<((t: string | undefined) => void)[]>([]);
  /** Cloudflare 가 체크 상자를 띄웠다. 그 전엔 상자를 숨겨 폼 간격이 하나 더 생기지 않게 한다 */
  const [interactive, setInteractive] = useState(false);

  const settle = useCallback((value: string | undefined) => {
    const list = waiters.current;
    waiters.current = [];
    list.forEach((resolve) => resolve(value));
  }, []);

  useEffect(() => {
    if (!isCaptchaEnabled || !box.current) return;
    let cancelled = false;
    const el = box.current;
    loadTurnstile()
      .then((api) => {
        if (cancelled) return;
        widgetId.current = api.render(el, {
          sitekey: env.turnstileSiteKey,
          appearance: "interaction-only",
          theme: "auto",
          language: "ko",
          size: "flexible",
          "refresh-expired": "auto",
          callback: (t: string) => {
            token.current = t;
            failed.current = false;
            settle(t);
          },
          "before-interactive-callback": () => setInteractive(true),
          "after-interactive-callback": () => setInteractive(false),
          "expired-callback": () => {
            token.current = null;
          },
          "error-callback": () => {
            token.current = null;
            failed.current = true;
            settle(undefined);
          },
        });
      })
      .catch(() => {
        failed.current = true;
        settle(undefined);
      });
    return () => {
      cancelled = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
      settle(undefined);
    };
  }, [settle]);

  useImperativeHandle(
    ref,
    () => ({
      getToken() {
        if (!isCaptchaEnabled) return Promise.resolve(undefined);
        if (token.current) return Promise.resolve(token.current);
        if (failed.current) {
          // 오류 뒤에는 한 번 더 받아 본다
          failed.current = false;
          if (widgetId.current) window.turnstile?.reset(widgetId.current);
        }
        return new Promise((resolve) => {
          const timer = setTimeout(() => {
            waiters.current = waiters.current.filter((w) => w !== done);
            resolve(undefined);
          }, TOKEN_WAIT_MS);
          const done = (t: string | undefined) => {
            clearTimeout(timer);
            resolve(t);
          };
          waiters.current.push(done);
        });
      },
      reset() {
        token.current = null;
        if (widgetId.current) window.turnstile?.reset(widgetId.current);
      },
    }),
    [],
  );

  if (!isCaptchaEnabled) return null;
  // iframe 이 닫힌 shadow root 안에 있어 :empty 로는 못 숨긴다
  return <div ref={box} className={interactive ? undefined : "hidden"} />;
}

export const CAPTCHA_ERROR_TEXT = "보안 확인을 마치지 못했어요. 잠시 뒤 다시 시도해 주세요.";
