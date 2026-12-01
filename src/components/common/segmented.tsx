"use client";
import { cn } from "@/lib/utils";

interface Option<T extends string> {
  value: T;
  label: string;
}

/** 작은 세그먼트 선택 (종류·주/월 전환). 키보드 화살표로도 움직인다 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "default",
  className,
}: {
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "default";
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex rounded-lg bg-muted p-0.5", className)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const idx = options.findIndex((o) => o.value === value);
        const next = options[(idx + (e.key === "ArrowRight" ? 1 : options.length - 1)) % options.length];
        onChange(next.value);
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-md font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              size === "sm" ? "h-6 px-2.5 text-xs" : "h-7 px-3 text-sm",
              active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
