// 빠른 추가 시연 장면(랜딩 히어로, 로그인 화면)이 같이 쓰는 타이핑 도우미.
import type { ReactNode } from "react";

export interface Span {
  start: number;
  end: number;
}

// ── 한글 조합 단계: "늘" → ["ㄴ", "느", "늘"] ──────────────────────────────
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function composeSteps(ch: string): string[] {
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return [ch];
  const t = code % 28;
  const v = Math.floor(code / 28) % 21;
  const l = Math.floor(code / 28 / 21);
  const open = String.fromCharCode(0xac00 + (l * 21 + v) * 28);
  return t ? [CHO[l], open, ch] : [CHO[l], ch];
}

/** 사람이 한글을 칠 때 화면에 보이는 순서대로 문자열을 늘려 간다 */
export function typingFrames(text: string): string[] {
  const frames: string[] = [];
  let done = "";
  for (const ch of text) {
    for (const step of composeSteps(ch)) frames.push(done + step);
    done += ch;
  }
  return frames;
}

/** 다음 글자까지 쉬는 시간: 띄어쓰기 뒤는 길게, 낱자 사이는 조금씩 다르게 */
export function typingDelay(frame: string): number {
  return frame.endsWith(" ") ? 170 : 50 + Math.random() * 65;
}

/** AbortSignal 로 끊을 수 있는 잠깐 쉬기 */
export const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("aborted", "AbortError"));
    const id = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(id);
      reject(new DOMException("aborted", "AbortError"));
    });
  });

export const isAbort = (err: unknown) => (err as Error)?.name === "AbortError";

/** 빠른 추가 파서가 날짜·시각으로 잡는 구간을 칠한다. 구간을 다 친 뒤에만 칠한다 (실제 파서처럼) */
export function Highlighted({ text, spans, markClassName = "rounded bg-event-soft px-0.5 text-event" }: { text: string; spans: Span[]; markClassName?: string }) {
  const out: ReactNode[] = [];
  let i = 0;
  for (const s of spans) {
    if (text.length <= s.start) break;
    if (i < s.start) out.push(text.slice(i, s.start));
    const part = text.slice(s.start, Math.min(s.end, text.length));
    out.push(
      text.length >= s.end ? (
        <mark key={s.start} className={markClassName}>
          {part}
        </mark>
      ) : (
        part
      ),
    );
    i = Math.min(s.end, text.length);
  }
  if (i < text.length) out.push(text.slice(i));
  return <>{out}</>;
}
