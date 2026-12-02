import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { toDateKey } from "@shared/time.ts";
import type { Item } from "@shared/types.ts";
import type { TodayView } from "@/lib/data/selectors";
import { DayTimeline } from "./day-timeline";

const dateKey = toDateKey(new Date());
const at = (hhmm: string) => new Date(`${dateKey}T${hhmm}:00+09:00`);
const iso = (hhmm: string) => at(hhmm).toISOString();

const base: Item = {
  id: "",
  user_id: "local",
  kind: "event",
  title: "",
  notes: null,
  starts_at: null,
  ends_at: null,
  due_at: null,
  all_day: false,
  timezone: "Asia/Seoul",
  source: "manual",
  external_id: null,
  external_url: null,
  done_at: null,
  created_at: new Date().toISOString(),
  parent_id: null,
  version: 1,
};
const event = (id: string, title: string, start: string, end?: string, extra: Partial<Item> = {}): Item => ({ ...base, id, title, starts_at: iso(start), ends_at: end ? iso(end) : null, ...extra });
const habit = (id: string, title: string, times: string[], done = false) => ({ item: { ...base, id, kind: "habit" as const, title }, times, done, streak: 1 });

const emptyView: TodayView = { dateKey, habits: [], tasks: [], doneTasks: [], nextEvent: null, todayEvents: [], aiReminders: [], progress: { done: 0, total: 0 } };

const meta = {
  title: "오늘/하루 흐름",
  component: DayTimeline,
  args: {
    view: {
      ...emptyView,
      habits: [habit("h1", "점심 영양제", ["12:30"], true), habit("h2", "운동가기", ["20:00"], true)],
    },
    rules: new Map(),
    now: at("21:58"),
    onOpen: fn(),
    onCreateAt: fn(),
  },
  // 실제 화면처럼 사이드 칸 높이를 꽉 채운다.
  decorators: [(Story) => <div className="h-[640px] w-72"><Story /></div>],
} satisfies Meta<typeof DayTimeline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 습관만: Story = { name: "습관만 (지금이 마지막)" };

export const 일정섞임: Story = {
  name: "일정과 습관 섞임",
  args: {
    now: at("10:20"),
    view: {
      ...emptyView,
      todayEvents: [
        event("e1", "팀 주간 회의", "09:30", "10:30"),
        event("e2", "치과", "15:00", "16:00", { source: "gcal" }),
        event("e3", "생일", "00:00", undefined, { all_day: true }),
      ],
      habits: [habit("h1", "아침 스트레칭", ["08:00"], true), habit("h2", "점심 영양제", ["12:30"]), habit("h3", "물 마시기", ["12:40"])],
    },
  },
};

export const 낮은칸: Story = {
  name: "낮은 칸 (겹침 밀어내기)",
  decorators: [(Story) => <div className="h-[260px] w-72"><Story /></div>],
  args: 일정섞임.args,
};

export const 비었음: Story = { name: "시간 정해진 게 없음", args: { view: emptyView } };
