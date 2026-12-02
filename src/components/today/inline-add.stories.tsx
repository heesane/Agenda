import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { InlineAdd } from "./inline-add";

const meta = {
  title: "오늘/한 줄 추가",
  component: InlineAdd,
  decorators: [(Story) => <div className="w-96"><Story /></div>],
} satisfies Meta<typeof InlineAdd>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 입력하면 데모 저장소에 할 일이 추가된다 */
export const 기본: Story = {};
