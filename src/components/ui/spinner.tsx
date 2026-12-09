// 기다리는 중 표시. 화면 전환·데이터 불러오기·저장처럼 끝날 때까지 사용자가 기다려야 할 때 쓴다 (2026-12-09 Ted).
// 아이콘은 앱 전체가 쓰는 lucide 의 Loader2 (따로 그리지 않는다). 움직임 줄이기 설정이면 돌지 않고 글자로만 알린다.
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** 작은 스피너. 버튼 안이나 글자 옆에 둔다. label 은 화면 읽기 프로그램용 (보이는 글자가 따로 있으면 decorative) */
export function Spinner({ className, label = "불러오는 중", decorative = false }: { className?: string; label?: string; decorative?: boolean }) {
  return (
    <Loader2
      className={cn("size-4 shrink-0 motion-safe:animate-spin", className)}
      {...(decorative ? { "aria-hidden": true } : { role: "status", "aria-label": label })}
    />
  );
}

/** 화면 하나를 통째로 기다릴 때: 가운데 스피너와 무엇을 기다리는지 한 줄 */
export function PageSpinner({ label = "불러오는 중이에요", className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-1 flex-col items-center justify-center gap-3 py-24 text-sm text-muted-foreground", className)}>
      <Spinner decorative className="size-6" />
      <span>{label}</span>
    </div>
  );
}
