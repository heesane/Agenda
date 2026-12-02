import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { Item } from "@shared/types.ts";
import { NextEventCard } from "./next-event-card";

const now = new Date();
const inMinutes = (m: number) => new Date(now.getTime() + m * 60_000).toISOString();

const event: Item = {
  id: "demo-event",
  user_id: "local",
  kind: "event",
  title: "팀 주간 회의",
  notes: "지난주 액션 아이템 확인",
  starts_at: inMinutes(45),
  ends_at: inMinutes(105),
  due_at: null,
  all_day: false,
  timezone: "Asia/Seoul",
  source: "manual",
  external_id: null,
  external_url: null,
  done_at: null,
  created_at: now.toISOString(),
  parent_id: null,
  version: 1,
};

const meta = {
  title: "오늘/다음 일정 카드",
  component: NextEventCard,
  args: { event, now, onOpen: fn() },
  decorators: [(Story) => <div className="w-80"><Story /></div>],
} satisfies Meta<typeof NextEventCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 곧시작: Story = { name: "곧 시작" };
export const 내일: Story = { args: { event: { ...event, title: "치과", starts_at: inMinutes(60 * 20), ends_at: inMinutes(60 * 21) } } };
export const 일정없음: Story = { name: "일정 없음", args: { event: null } };
