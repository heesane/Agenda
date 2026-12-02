import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { HeroDemo } from "./hero-demo";

/** 소개 페이지 히어로 오른쪽 ⌘K 빠른 추가 장면. 다섯 예시를 차례로 돌린다 (reduced-motion 이면 첫 장면 완성 화면만) */
const meta = {
  title: "소개 페이지/히어로 장면",
  component: HeroDemo,
  parameters: { layout: "centered" },
  // 실제 페이지처럼 .landing 토큰 안, 히어로 오른쪽 칸 너비로 그린다
  decorators: [(Story) => <div className="landing w-[480px] max-w-[calc(100vw-2rem)] p-4"><Story /></div>],
} satisfies Meta<typeof HeroDemo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {};
