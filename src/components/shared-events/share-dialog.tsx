"use client";
// 공유 일정 공유 관리 (만든 사람만): 링크 복사, 멤버 목록·역할, 링크 다시 만들기(예전 링크 무효), 멤버 내보내기.
import { Copy, RefreshCw, UserMinus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Item, TripMember } from "@shared/types.ts";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRepo } from "@/lib/data/provider";
import { useQueryClient } from "@tanstack/react-query";

const ROLE_OPTIONS = [
  { value: "editor", label: "편집" },
  { value: "viewer", label: "보기만" },
] as const;

export function ShareDialog({ open, onOpenChange, trip, members }: { open: boolean; onOpenChange: (open: boolean) => void; trip: Item; members: TripMember[] }) {
  const repo = useRepo();
  const qc = useQueryClient();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const link = code ? `${window.location.origin}/s/${code}` : "";

  useEffect(() => {
    if (!open) return;
    let alive = true;
    repo
      .shareTrip(trip.id)
      .then((c) => alive && setCode(c))
      .catch((err) => toast.error(err instanceof Error ? err.message : "공유 링크를 만들지 못했어요"))
      .finally(() => void qc.invalidateQueries({ queryKey: ["snapshot"] }));
    return () => {
      alive = false;
    };
  }, [open, repo, trip.id, qc]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("링크를 복사했어요");
    } catch {
      toast.error("복사하지 못했어요. 링크를 길게 눌러 복사해 주세요");
    }
  };

  const rotate = async () => {
    setBusy(true);
    try {
      setCode(await repo.shareTrip(trip.id, true));
      toast("새 링크를 만들었어요. 예전 링크는 더 이상 열리지 않아요");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "링크를 다시 만들지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  const change = async (userId: string, role: "editor" | "viewer" | "removed", name: string) => {
    try {
      await repo.setTripMember(trip.id, userId, role);
      if (role === "removed") toast(`${name || "멤버"}를 내보냈어요. 링크를 아는 다른 사람을 막으려면 링크를 다시 만들어 주세요`);
      void qc.invalidateQueries({ queryKey: ["snapshot"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "멤버를 바꾸지 못했어요");
    }
  };

  const others = members.filter((m) => m.role !== "owner");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>공유</DialogTitle>
          <DialogDescription>링크를 받은 사람은 로그인한 뒤 멤버가 되고, 세부 일정을 같이 보고 고칠 수 있어요. 내 다른 일정은 보이지 않아요.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Input readOnly value={link} placeholder="링크를 만드는 중이에요" aria-label="공유 링크" onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
            <Button type="button" onClick={() => void copy()} disabled={!code}>
              <Copy /> 복사
            </Button>
          </div>
          <Button type="button" variant="ghost" size="sm" className="self-start text-muted-foreground" onClick={() => void rotate()} disabled={busy || !code}>
            <RefreshCw /> 링크 다시 만들기
          </Button>
        </div>

        <section aria-label="멤버" className="flex flex-col">
          <h3 className="mb-1 text-[13px] font-semibold text-muted-foreground">
            멤버 <span className="ml-1 font-normal tabular">{members.length || 1}</span>
          </h3>
          <ul className="flex flex-col">
            {members
              .filter((m) => m.role === "owner")
              .map((m) => (
                <li key={m.user_id} className="flex min-h-11 items-center justify-between border-b border-border/60 text-sm">
                  <span className="truncate">{m.display_name || "나"}</span>
                  <span className="text-xs text-muted-foreground">만든 사람</span>
                </li>
              ))}
            {others.length === 0 && <li className="py-2 text-sm text-muted-foreground">아직 들어온 사람이 없어요</li>}
            {others.map((m) => (
              <li key={m.user_id} className="flex min-h-11 items-center gap-2 border-b border-border/60 text-sm last:border-b-0">
                <span className="min-w-0 flex-1 truncate">{m.display_name || "멤버"}</span>
                <Segmented label={`${m.display_name} 권한`} size="sm" value={m.role as "editor" | "viewer"} options={ROLE_OPTIONS} onChange={(v) => void change(m.user_id, v, m.display_name)} />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`${m.display_name} 내보내기`} title="내보내기" onClick={() => void change(m.user_id, "removed", m.display_name)}>
                  <UserMinus />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      </DialogContent>
    </Dialog>
  );
}
