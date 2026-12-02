import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { KIND_OPTIONS } from "./kind";
import { Segmented } from "./segmented";

const meta = {
  title: "공통/세그먼트",
  component: Segmented,
  args: { label: "종류", value: "event", options: KIND_OPTIONS, onChange: () => {} },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <Segmented {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof Segmented>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {};
export const 작게: Story = { args: { size: "sm" } };
export const 주월전환: Story = {
  name: "주·월 전환",
  args: {
    label: "보기",
    value: "week",
    options: [
      { value: "week", label: "주" },
      { value: "month", label: "월" },
    ],
  },
};
