import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { KindBadge, KindDot } from "./kind";

const meta = {
  title: "공통/항목 종류",
  component: KindBadge,
  args: { kind: "event" },
  argTypes: { kind: { control: "inline-radio", options: ["event", "task", "habit"] } },
} satisfies Meta<typeof KindBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 배지: Story = {};

export const 전체: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      {(["event", "task", "habit"] as const).map((kind) => (
        <div key={kind} className="flex items-center gap-3">
          <KindDot kind={kind} />
          <KindBadge kind={kind} />
        </div>
      ))}
    </div>
  ),
};
