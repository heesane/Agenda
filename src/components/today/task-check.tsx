"use client";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function TaskCheck({ done, onToggle, label }: { done: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onToggle}
      className={cn(
        "flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border-[1.5px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        done ? "border-foreground/70 bg-foreground/70 text-background" : "border-muted-foreground/50 hover:border-foreground",
      )}
    >
      <Check className={cn("size-3.5 stroke-[3]", done ? "opacity-100" : "opacity-0")} />
    </button>
  );
}
