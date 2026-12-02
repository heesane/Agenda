import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LoginGreeting } from "./login-greeting";

/** 로그인 화면 제목. 시간대에 따라 인사만 바뀌고, 누가 들어올지 모르니 이름은 넣지 않는다 */
const meta = {
  title: "로그인/인사",
  component: LoginGreeting,
  parameters: { layout: "padded" },
} satisfies Meta<typeof LoginGreeting>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {};

export const 모바일: Story = { globals: { viewport: { value: "mobile2", isRotated: false } } };
