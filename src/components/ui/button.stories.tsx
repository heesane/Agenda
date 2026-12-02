import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Plus, Trash2 } from "lucide-react";
import { fn } from "storybook/test";
import { Button } from "./button";

const meta = {
  title: "UI/Button",
  component: Button,
  args: { children: "저장", onClick: fn() },
  argTypes: {
    variant: { control: "select", options: ["default", "outline", "secondary", "ghost", "destructive", "link"] },
    size: { control: "select", options: ["xs", "sm", "default", "lg", "icon", "icon-xs", "icon-sm", "icon-lg"] },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {};

export const 변형: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-center gap-2">
      {(["default", "outline", "secondary", "ghost", "destructive", "link"] as const).map((variant) => (
        <Button key={variant} {...args} variant={variant}>
          {variant}
        </Button>
      ))}
    </div>
  ),
};

export const 크기: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      {(["xs", "sm", "default", "lg"] as const).map((size) => (
        <Button key={size} {...args} size={size}>
          {size}
        </Button>
      ))}
    </div>
  ),
};

export const 아이콘: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      <Button {...args}>
        <Plus /> 새 일정
      </Button>
      <Button {...args} size="icon" variant="outline" aria-label="추가">
        <Plus />
      </Button>
      <Button {...args} size="icon" variant="destructive" aria-label="지우기">
        <Trash2 />
      </Button>
    </div>
  ),
};

export const 비활성: Story = { args: { disabled: true } };
