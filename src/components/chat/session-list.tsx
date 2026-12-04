"use client";
// 채팅 대화 목록. 데스크톱은 채팅 화면 왼쪽 칸, 모바일은 시트 안에 같은 목록을 쓴다.
// 이름 바꾸기는 그 줄에서 바로 고치고(Enter 저장, Esc 취소), 지우기는 한 번 더 묻는다 (메시지가 같이 지워져 되돌릴 수 없다).
import { MoreHorizontal, Pencil, SquarePen, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { formatTime, relativeDayLabel, toDateKey } from "@shared/time.ts";
import type { ChatSession } from "@shared/types.ts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useChatSessions, useDeleteSession, useRenameSession } from "@/lib/data/hooks";
import { cn } from "@/lib/utils";

/** "15:20" (오늘), "어제", "12월 3일" */
function whenLabel(iso: string, today: string): string {
  const key = toDateKey(new Date(iso));
  return key === today ? formatTime(iso) : relativeDayLabel(key, today);
}

export function SessionList({
  activeId,
  onSelect,
  onNew,
  onDeleted,
}: {
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  /** 지운 대화가 지금 보던 대화면 새 대화로 옮긴다 */
  onDeleted: (id: string) => void;
}) {
  const { data: sessions = [], isLoading } = useChatSessions();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ChatSession | null>(null);
  const rename = useRenameSession();
  const remove = useDeleteSession();
  const today = toDateKey(new Date());

  const saveTitle = async (session: ChatSession, value: string) => {
    setRenaming(null);
    const title = value.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!title || title === session.title) return;
    try {
      await rename.mutateAsync({ id: session.id, title });
    } catch {
      toast.error("이름을 바꾸지 못했어요");
    }
  };

  const confirmDelete = async () => {
    const target = deleting;
    if (!target) return;
    try {
      await remove.mutateAsync(target.id);
      setDeleting(null);
      onDeleted(target.id);
      toast(`"${target.title}" 대화를 지웠어요`);
    } catch {
      toast.error("대화를 지우지 못했어요");
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="p-3">
        <Button variant="outline" className="w-full justify-start gap-2" onClick={onNew}>
          <SquarePen /> 새 대화
        </Button>
      </div>
      <nav aria-label="대화 목록" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
        {isLoading ? (
          <div className="flex flex-col gap-2 px-1 pt-1" aria-busy aria-label="대화 목록 불러오는 중">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <p className="px-2 py-3 text-xs leading-relaxed text-muted-foreground">아직 대화가 없어요. 입력창에 처음 말을 걸면 여기에 대화가 생겨요.</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {sessions.map((s) => {
              const active = s.id === activeId;
              return (
                <li key={s.id} className={cn("group relative flex items-center rounded-lg", active ? "bg-muted" : "hover:bg-muted/60")}>
                  {renaming === s.id ? (
                    <input
                      autoFocus
                      defaultValue={s.title}
                      maxLength={80}
                      aria-label="대화 이름"
                      // 열리자마자 기존 이름을 통째로 선택해 둔다 (바로 새 이름을 치면 바뀌게)
                      onFocus={(e) => e.currentTarget.select()}
                      onBlur={(e) => void saveTitle(s, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setRenaming(null);
                        }
                      }}
                      className="m-1 h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelect(s.id)}
                      aria-current={active ? "page" : undefined}
                      className="flex min-w-0 flex-1 flex-col items-start gap-0.5 px-2.5 py-2 text-left"
                    >
                      <span className={cn("w-full truncate text-sm", active ? "font-medium text-foreground" : "text-foreground/90")}>{s.title}</span>
                      <span className="text-[11px] text-muted-foreground tabular">{whenLabel(s.updated_at, today)}</span>
                    </button>
                  )}
                  {renaming !== s.id && (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label={`${s.title} 대화 메뉴`}
                        className={cn(
                          "mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-background hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[popup-open]:opacity-100",
                          active ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover:opacity-100",
                        )}
                      >
                        <MoreHorizontal className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-36">
                        <DropdownMenuItem onClick={() => setRenaming(s.id)}>
                          <Pencil /> 이름 바꾸기
                        </DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onClick={() => setDeleting(s)}>
                          <Trash2 /> 지우기
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>이 대화를 지울까요?</DialogTitle>
            <DialogDescription>
              &ldquo;{deleting?.title}&rdquo; 대화의 메시지가 모두 지워지고 되돌릴 수 없어요. 대화에서 저장한 일정·할 일·습관은 그대로 남아요.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              취소
            </Button>
            <Button variant="destructive" onClick={() => void confirmDelete()} disabled={remove.isPending}>
              지우기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
