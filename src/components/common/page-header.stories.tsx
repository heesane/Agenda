import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "./page-header";

const meta = {
  title: "공통/페이지 머리말",
  component: PageHeader,
  parameters: { layout: "padded" },
  args: { title: "오늘", subtitle: "12월 2일 수요일" },
} satisfies Meta<typeof PageHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {};
export const 동작버튼: Story = {
  name: "동작 버튼",
  args: {
    title: "캘린더",
    subtitle: "2026년 12월",
    actions: (
      <Button size="sm">
        <Plus /> 새 일정
      </Button>
    ),
  },
};
