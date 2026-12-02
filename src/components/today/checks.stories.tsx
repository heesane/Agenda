import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { StreakCheck } from "./streak-check";
import { TaskCheck } from "./task-check";

const meta = {
  title: "오늘/체크",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const 할일체크: Story = {
  name: "할 일 체크",
  render: function Render() {
    const [done, setDone] = useState(false);
    return (
      <label className="flex items-center gap-3 text-sm">
        <TaskCheck done={done} onToggle={() => setDone((d) => !d)} label="택배 반품 접수" />
        <span className={done ? "text-muted-foreground line-through" : ""}>택배 반품 접수</span>
      </label>
    );
  },
};

export const 습관링: Story = {
  name: "습관 연속 기록 링",
  render: function Render() {
    const [done, setDone] = useState(false);
    return (
      <div className="flex items-center gap-6">
        {[24, 28, 36].map((size) => (
          <StreakCheck key={size} size={size} done={done} onToggle={() => setDone((d) => !d)} label="운동 30분" />
        ))}
      </div>
    );
  },
};
