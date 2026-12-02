import { Users } from "lucide-react";
import { cn } from "@/lib/utils";

/** 공유 일정에 속한 항목 표시 (내 일정과 구분). Google 일정의 G 표시와 같은 자리에 쓴다 */
export function SharedMark({ className, title = "공유 일정" }: { className?: string; title?: string }) {
  return <Users role="img" aria-label={title} className={cn("inline-block size-3.5 shrink-0", className)}><title>{title}</title></Users>;
}
