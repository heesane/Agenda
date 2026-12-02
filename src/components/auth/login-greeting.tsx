"use client";
// 시간대에 따라 바뀌는 인사. 현재 시각은 브라우저에서만 정한다 (서버 프리렌더에는 기본 문구).
// 누가 로그인할지 모르는 화면이라 이름은 넣지 않는다 (2026-12-03, 예전엔 "Ted" 가 박혀 있었다).
import { formatKoDate, toDateKey, zonedParts } from "@shared/time.ts";
import { useMounted } from "@/hooks/use-mounted";

function greeting(hour: number) {
  if (hour < 5) return "늦은 밤이에요";
  if (hour < 11) return "좋은 아침이에요";
  if (hour < 17) return "좋은 오후예요";
  return "좋은 저녁이에요";
}

export function LoginGreeting() {
  const mounted = useMounted();
  const now = mounted ? new Date() : null;

  return (
    <div>
      {/* 모바일에서는 왼쪽 칸이 없으니 날짜와 종류 점만 짧게 */}
      <p className="mb-3 flex h-5 items-center gap-2 text-[13px] text-muted-foreground md:hidden">
        {now && (
          <>
            <span className="font-semibold text-now">오늘</span>
            <span className="tabular">{formatKoDate(toDateKey(now))}</span>
            <span className="ml-1 flex gap-1" aria-hidden>
              <span className="size-1.5 rounded-full bg-event" />
              <span className="size-1.5 rounded-full bg-task" />
              <span className="size-1.5 rounded-full bg-habit" />
            </span>
          </>
        )}
      </p>
      <h1 className="text-[26px] font-semibold tracking-tight animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500">
        {now ? greeting(zonedParts(now).hour) : "어서 오세요"}
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground animate-in fade-in slide-in-from-bottom-2 fill-mode-both delay-100 duration-500">
        로그인하면 오늘 하루로 바로 넘어가요.
      </p>
    </div>
  );
}
