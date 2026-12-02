import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { OwnedSharedTrip } from "@/lib/data/repository";
import { DeleteAccountDialog, SharedTripsWarning } from "./delete-account";

/**
 * 설정 → 계정 → 회원 탈퇴 확인 창. 실제 버튼(DeleteAccountButton)은 Supabase 모드에서만 보여서
 * (Storybook 은 데모 저장소라 계정이 없다) 여기서는 창만 그린다. "탈퇴"를 적어야 버튼이 켜진다.
 */
const meta = {
  title: "설정/회원 탈퇴",
  parameters: { layout: "centered" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const TRIPS: OwnedSharedTrip[] = [
  { id: "t1", title: "제주 여행", memberCount: 2 },
  { id: "t2", title: "부산 출장", memberCount: 1 },
];

function Demo({ trips }: { trips: OwnedSharedTrip[] | null }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        탈퇴 창 열기
      </Button>
      <DeleteAccountDialog open={open} onOpenChange={setOpen} trips={trips} onConfirm={() => setOpen(false)} />
    </>
  );
}

export const 공유일정있음: Story = { name: "공유한 일정이 있을 때", render: () => <Demo trips={TRIPS} /> };
export const 공유일정없음: Story = { name: "공유한 일정이 없을 때", render: () => <Demo trips={[]} /> };
export const 확인중: Story = { name: "공유 일정 확인 중", render: () => <Demo trips={null} /> };

export const 경고만: Story = {
  name: "노란 경고 (밝은·어두운 테마)",
  render: () => (
    <div className="flex w-[420px] flex-col gap-4">
      <SharedTripsWarning trips={TRIPS} />
      <div className="dark rounded-lg bg-background p-4">
        <SharedTripsWarning trips={TRIPS} />
      </div>
    </div>
  ),
};
