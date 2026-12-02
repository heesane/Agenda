import path from "node:path";
import type { StorybookConfig } from "@storybook/nextjs-vite";
import tailwindcss from "@tailwindcss/vite";

const root = path.resolve(import.meta.dirname, "..");

const config: StorybookConfig = {
  framework: { name: "@storybook/nextjs-vite", options: {} },
  stories: ["../src/**/*.mdx", "../src/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  // 아이콘·매니페스트만 쓴다. sw.js 는 스토리에서 등록하지 않는다
  staticDirs: [{ from: "../public", to: "/" }],
  core: { disableTelemetry: true },
  async viteFinal(viteConfig) {
    viteConfig.plugins = [...(viteConfig.plugins ?? []), tailwindcss()];
    viteConfig.resolve ??= {};
    viteConfig.resolve.alias = {
      ...(viteConfig.resolve.alias as Record<string, string> | undefined),
      "@": path.join(root, "src"),
      "@shared": path.join(root, "supabase/functions/_shared"),
    };
    // 라이브러리의 "use client" 지시문 경고는 스토리북 번들에서 의미가 없어 숨긴다
    viteConfig.build ??= {};
    viteConfig.build.rollupOptions ??= {};
    const prevOnwarn = viteConfig.build.rollupOptions.onwarn;
    viteConfig.build.rollupOptions.onwarn = (warning, warn) => {
      if (warning.code === "MODULE_LEVEL_DIRECTIVE") return;
      if (prevOnwarn) prevOnwarn(warning, warn);
      else warn(warning);
    };
    return viteConfig;
  },
};

export default config;
