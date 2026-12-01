"use client";
// 시각 입력. "9" → 09:00, "930" → 09:30, "15:5" → 15:05 처럼 느슨하게 받아서 HH:mm 으로 맞춘다.
import { Clock } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function normalizeTime(raw: string): string | null {
  const s = raw.trim().replace(/[시.]/g, ":").replace(/\s/g, "").replace(/분$/, "");
  let h: number;
  let m: number;
  if (/^\d{1,2}$/.test(s)) { h = Number(s); m = 0; }
  else if (/^\d{3,4}$/.test(s)) { h = Number(s.slice(0, -2)); m = Number(s.slice(-2)); }
  else if (/^\d{1,2}:\d{1,2}$/.test(s)) { [h, m] = s.split(":").map(Number); }
  else if (/^\d{1,2}:$/.test(s)) { h = Number(s.slice(0, -1)); m = 0; }
  else return null;
  if (h > 23 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function TimeField({
  value,
  onChange,
  id,
  className,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && draft !== "" && normalizeTime(draft) === null;
  return (
    <div className={cn("relative", className)}>
      <Clock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        value={draft ?? value}
        placeholder="09:00"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft === null) return;
          const t = normalizeTime(draft);
          if (t) onChange(t);
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        className="tabular h-9 w-full rounded-lg border border-input bg-transparent pr-2 pl-9 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30"
      />
    </div>
  );
}
