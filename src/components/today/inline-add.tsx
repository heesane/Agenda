"use client";
// 할 일 목록 끝의 한 줄 추가. "금요일까지 보고서"처럼 적으면 마감까지 읽는다.
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { isoWithOffset } from "@shared/chat-core.ts";
import { parseKoreanInput } from "@shared/parse-ko.ts";
import { createItemInput } from "@shared/schemas.ts";
import { useCreateItem } from "@/lib/data/hooks";

export function InlineAdd() {
  const [text, setText] = useState("");
  const create = useCreateItem();

  const submit = async () => {
    const value = text.trim();
    if (!value) return;
    const p = parseKoreanInput(value, new Date());
    // 이 입력창은 할 일 전용이지만, 시각이 분명한 일정·습관이면 그 종류로 만든다
    const raw: Record<string, unknown> = { kind: p.kind, title: p.title };
    if (p.kind === "event" && p.missingTime) { raw.kind = "task"; if (p.dateKey) raw.due_at = isoWithOffset(new Date(p.starts_at!)); }
    else {
      if (p.starts_at) raw.starts_at = isoWithOffset(new Date(p.starts_at));
      if (p.ends_at) raw.ends_at = isoWithOffset(new Date(p.ends_at));
      if (p.due_at) raw.due_at = isoWithOffset(new Date(p.due_at));
      if (p.kind === "habit") { raw.rrule = p.rrule; raw.times = p.times; }
    }
    const v = createItemInput.safeParse(raw);
    if (!v.success) return toast.error(v.error.issues[0]?.message ?? "입력을 확인해 주세요");
    setText("");
    try {
      await create.mutateAsync({ input: v.data });
      if (v.data.kind !== "task") toast.success(`${v.data.kind === "event" ? "일정" : "습관"}으로 추가했어요`, { description: v.data.title });
    } catch (err) {
      setText(value);
      toast.error(err instanceof Error ? err.message : "추가하지 못했어요");
    }
  };

  return (
    <li className="flex min-h-12 items-center gap-3">
      <span className="flex w-7 justify-center text-muted-foreground">
        <Plus className="size-4" />
      </span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void submit();
          }
        }}
        placeholder="할 일 추가"
        aria-label="할 일 추가"
        maxLength={200}
        className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
      />
    </li>
  );
}
