import type { Decorator, Preview } from "@storybook/nextjs-vite";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DataProvider } from "@/lib/data/provider";
import "./preview.css";

/**
 * 앱의 Providers 와 같되 서비스 워커 등록만 뺀다.
 * 데이터는 Supabase 환경 변수가 없으므로 로컬 데모 저장소(localStorage)에서 나온다.
 * 테마는 툴바의 값으로 next-themes 를 고정한다 (앱의 ThemeToggle 도 같은 훅을 쓴다).
 */
const withAppProviders: Decorator = (Story, context) => (
  <ThemeProvider attribute="class" forcedTheme={context.globals.theme ?? "light"} disableTransitionOnChange>
    <DataProvider>
      <TooltipProvider>
        <div className="bg-background text-foreground font-sans">
          <Story />
        </div>
        <Toaster position="top-center" richColors closeButton />
      </TooltipProvider>
    </DataProvider>
  </ThemeProvider>
);

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "색 테마",
      toolbar: {
        title: "테마",
        icon: "mirror",
        items: [
          { value: "light", title: "라이트", icon: "sun" },
          { value: "dark", title: "다크", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light" },
  decorators: [withAppProviders],
  parameters: {
    layout: "centered",
    nextjs: { appDirectory: true },
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    a11y: { test: "todo" },
    backgrounds: { disable: true },
    options: {
      storySort: { order: ["소개", "공통", "UI", "오늘", "채팅", "화면"] },
    },
  },
  tags: ["autodocs"],
};

export default preview;
