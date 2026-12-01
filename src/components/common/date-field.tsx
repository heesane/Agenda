"use client";
// 자체 날짜 선택기. 브라우저마다 다르게 생긴 <input type="date"> 대신 쓴다 (Tauri 의 WebView2/WKWebView 차이 방지).
import { CalendarIcon } from "lucide-react";
import { ko } from "react-day-picker/locale";
import { useState } from "react";
import { formatKoDate, parseDateKey } from "@shared/time.ts";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");

export function DateField({
  value,
  onChange,
  id,
  placeholder = "날짜 선택",
  className,
}: {
  value: string | null;
  onChange: (key: string) => void;
  id?: string;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? (() => { const { year, month, day } = parseDateKey(value); return new Date(year, month - 1, day); })() : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        className={cn(
          "flex h-9 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
          !value && "text-muted-foreground",
          className,
        )}
      >
        <CalendarIcon className="size-4 text-muted-foreground" />
        <span className="tabular">{value ? formatKoDate(value) : placeholder}</span>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={ko}
          selected={selected}
          defaultMonth={selected}
          onSelect={(d) => {
            if (!d) return;
            onChange(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
