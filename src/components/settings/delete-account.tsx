"use client";
// 설정 → 계정 → 회원 탈퇴. 서버는 supabase/functions/delete-account, DB 는 db/09-add-account-deletion.sql.
// 내가 만든 공유 일정에 다른 멤버가 있으면 같이 지워진다는 걸 노란 경고 표지판과 함께 먼저 보여 준다 (2026-12-02 Ted).
// 실수로 누르지 않게 "탈퇴"를 직접 적어야 버튼이 켜진다.
import { useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { DELETE_ACCOUNT_WORD } from "@shared/schemas.ts";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRepo } from "@/lib/data/provider";
import type { OwnedSharedTrip } from "@/lib/data/repository";

/** 설정 화면의 "탈퇴하기" 버튼. 누르면 공유 일정을 확인하고 확인 창을 연다 */
export function DeleteAccountButton() {
  const repo = useRepo();
  const qc = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /** null: 아직 확인 중 */
  const [trips, setTrips] = useState<OwnedSharedTrip[] | null>(null);
  const [busy, setBusy] = useState(false);

  const openDialog = () => {
    setTrips(null);
    setOpen(true);
    repo
      .ownedSharedTrips()
      .then(setTrips)
      // 확인을 못 하면 있을 수도 있다고 보고 경고를 띄운다
      .catch(() => setTrips([{ id: "unknown", title: "", memberCount: 0 }]));
  };

  const confirm = async () => {
    setBusy(true);
    try {
      await repo.deleteAccount();
      qc.clear();
      toast("탈퇴했어요. 계정과 데이터를 모두 지웠어요");
      router.replace("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "탈퇴하지 못했어요");
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="ghost" size="sm" className="text-destructive" onClick={openDialog}>
        탈퇴하기
      </Button>
      <DeleteAccountDialog open={open} onOpenChange={(v) => !busy && setOpen(v)} trips={trips} busy={busy} onConfirm={() => void confirm()} />
    </>
  );
}

export function DeleteAccountDialog({
  open,
  onOpenChange,
  trips,
  busy = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null: 공유 일정 확인 중 */
  trips: OwnedSharedTrip[] | null;
  busy?: boolean;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState("");
  const ready = typed.trim() === DELETE_ACCOUNT_WORD && trips !== null && !busy;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setTyped("");
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>정말 탈퇴할까요?</DialogTitle>
          <DialogDescription>할 일, 습관과 체크 기록, 일정, 채팅, 알림 설정, Claude 키, Google 연결까지 모두 지워져요. 되돌릴 수 없어요.</DialogDescription>
        </DialogHeader>

        {trips && trips.length > 0 && <SharedTripsWarning trips={trips} />}
        <p className="text-xs text-muted-foreground">친구가 공유한 일정에 내가 넣은 세부 일정은 지우지 않고, 그 일정을 만든 사람 것으로 남겨요.</p>

        <div className="flex flex-col gap-2">
          <label htmlFor="delete-confirm" className="text-sm">
            확인을 위해 <strong className="font-semibold">{DELETE_ACCOUNT_WORD}</strong>라고 적어 주세요
          </label>
          <Input
            id="delete-confirm"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && ready) onConfirm();
            }}
            disabled={busy}
          />
        </div>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={busy} />}>취소</DialogClose>
          <Button variant="destructive" disabled={!ready} onClick={onConfirm}>
            {(busy || trips === null) && <Spinner decorative />}
            {busy ? "지우는 중" : trips === null ? "확인 중" : "탈퇴하기"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** 노란 경고 표지판. 표지판 색은 밝은·어두운 테마 모두 같게 둔다 */
export function SharedTripsWarning({ trips }: { trips: OwnedSharedTrip[] }) {
  const known = trips.filter((t) => t.title);
  return (
    <div role="alert" className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-50">
      <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 fill-amber-400 text-amber-950" />
      <div className="min-w-0 text-sm">
        <p className="font-semibold">공유한 일정이 있어요!</p>
        <p className="mt-1 leading-relaxed">회원 탈퇴를 하면 모든 공유된 일정들이 지워지고, 친구들도 일정을 볼 수 없어요.</p>
        {known.length > 0 && (
          <ul className="mt-2 flex flex-col gap-0.5">
            {known.map((t) => (
              <li key={t.id} className="truncate">
                · {t.title} <span className="opacity-70">(함께 보는 사람 {t.memberCount}명)</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
