"use client";
// 습관 체크 버튼. Streaks 처럼 링 안에 체크가 들어가고, 탭 한 번으로 체크·해제한다.
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function StreakCheck({ done, onToggle, label, size = 28 }: { done: boolean; onToggle: () => void; label: string; size?: number }) {
  const r = (size - 4) / 2;
  const c = 2 * Math.PI * r;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onToggle}
      className="group relative flex shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={2} className="stroke-border" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={done ? 0 : c}
          className="stroke-habit transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className={cn("absolute inset-[4px] flex items-center justify-center rounded-full transition-colors", done ? "bg-habit text-white dark:text-background" : "group-hover:bg-habit-soft")}>
        <Check className={cn("size-3.5 stroke-[3] transition-opacity", done ? "opacity-100" : "opacity-0 group-hover:opacity-40")} />
      </span>
    </button>
  );
}
