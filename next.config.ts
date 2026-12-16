import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseOrigin = supabaseUrl ? new URL(supabaseUrl).origin : "";
const supabaseWs = supabaseOrigin.replace(/^http/, "ws");
const isDev = process.env.NODE_ENV !== "production";
const turnstile = "https://challenges.cloudflare.com";
// 나리 날씨: 설정에서 켠 사람만 브라우저가 대략의 위치로 지금 날씨를 묻는다 (src/lib/weather/weather.ts)
const weatherApi = "https://api.open-meteo.com";

const analytics = "https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com";

// 로그인·가입 캡차(Cloudflare Turnstile)는 스크립트와 iframe 만 연다.
// Claude·Google Calendar 호출은 Edge Functions(chat·planner·gcal-sync)에서만 하므로 브라우저에서는 열지 않는다.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${turnstile} https://www.googletagmanager.com${isDev ? " 'unsafe-eval'" : ""}`,
  `frame-src ${turnstile}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${analytics}`,
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin} ${supabaseWs} ${weatherApi} ${analytics}${isDev ? " ws://localhost:* http://localhost:*" : ""}`.trim(),
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // 개발 서버는 localhost 만 허용한다. 127.0.0.1 로 열면 HMR·JS 가 막혀 화면이 hydrate 되지 않는다 (개발 때만 쓰인다)
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
