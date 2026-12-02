import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { CalendarScreen } from "@/components/calendar/calendar-screen";
import { ChatScreen } from "@/components/chat/chat-screen";
import { ListsScreen } from "@/components/lists/lists-screen";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { AppShell } from "@/components/shell/app-shell";
import { TodayScreen } from "@/components/today/today-screen";

/** 앱 셸(사이드바·하단 탭)에 실제 화면을 넣어 본다. 데이터는 로컬 데모 저장소 */
const meta = {
  title: "화면/앱 화면",
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const screen = (pathname: string, node: ReactNode): Story => ({
  parameters: { nextjs: { appDirectory: true, navigation: { pathname } } },
  render: () => <AppShell>{node}</AppShell>,
});

export const 오늘 = screen("/today", <TodayScreen />);
export const 캘린더 = screen("/calendar", <CalendarScreen />);
export const 목록 = screen("/lists", <ListsScreen />);
export const 채팅 = screen("/chat", <ChatScreen />);
export const 설정 = screen("/settings", <SettingsScreen />);

export const 오늘_모바일: Story = {
  ...screen("/today", <TodayScreen />),
  name: "오늘 (모바일)",
  globals: { viewport: { value: "mobile2", isRotated: false } },
};
