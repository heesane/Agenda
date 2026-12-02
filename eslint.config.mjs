import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // 구조 분해로 필드를 뺄 때 쓰는 _ 접두 변수는 허용
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Deno 로 도는 Edge Functions 와 Tauri 빌드 산출물
    "supabase/functions/*/index.ts",
    "supabase/functions/_server/**",
    "src-tauri/**",
    "public/sw.js",
    "storybook-static/**",
  ]),
]);

export default eslintConfig;
