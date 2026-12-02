import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { StoredToolCall } from "@shared/types.ts";
import { ProposalCard } from "./proposal-card";

const tomorrowAt = (h: number) => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};

const createEvent: StoredToolCall = {
  id: "call-1",
  name: "create_item",
  status: "proposed",
  input: { kind: "event", title: "치과 예약", starts_at: tomorrowAt(10), ends_at: tomorrowAt(11), remind_before_min: 60 },
};

const meta = {
  title: "채팅/제안 카드",
  component: ProposalCard,
  args: { messageId: "msg-1", call: createEvent, items: [] },
  decorators: [(Story) => <div className="w-96"><Story /></div>],
} satisfies Meta<typeof ProposalCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 일정제안: Story = { name: "일정 제안" };
export const 할일제안: Story = {
  name: "할 일 제안",
  args: { call: { ...createEvent, id: "call-2", input: { kind: "task", title: "분기 보고서 초안", due_at: tomorrowAt(18) } } },
};
export const 습관제안: Story = {
  name: "습관 제안",
  args: { call: { ...createEvent, id: "call-3", input: { kind: "habit", title: "물 2L 마시기", rrule: "FREQ=DAILY", times: ["09:00", "15:00"] } } },
};
export const 저장됨: Story = { args: { call: { ...createEvent, status: "applied" } } };
export const 취소됨: Story = { args: { call: { ...createEvent, status: "dismissed" } } };
