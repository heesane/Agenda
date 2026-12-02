import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { DateField } from "./date-field";
import { TimeField } from "./time-field";

const meta = {
  title: "공통/날짜·시간 입력",
  parameters: { layout: "centered" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const 날짜: Story = {
  render: function Render() {
    const [value, setValue] = useState<string | null>(null);
    return (
      <div className="flex w-64 flex-col gap-2">
        <Label htmlFor="date">날짜</Label>
        <DateField id="date" value={value} onChange={setValue} />
        <p className="text-xs text-muted-foreground">선택: {value ?? "없음"}</p>
      </div>
    );
  },
};

export const 시간: Story = {
  render: function Render() {
    const [value, setValue] = useState("09:30");
    return (
      <div className="flex w-40 flex-col gap-2">
        <Label htmlFor="time">시간</Label>
        <TimeField id="time" value={value} onChange={setValue} />
        <p className="text-xs text-muted-foreground">값: {value}</p>
      </div>
    );
  },
};
