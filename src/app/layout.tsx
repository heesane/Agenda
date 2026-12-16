import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Analytics } from "@/components/analytics";
import localFont from "next/font/local";
import { Providers } from "@/components/providers";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const pretendard = localFont({
  src: "../fonts/PretendardVariable.woff2",
  variable: "--font-pretendard",
  display: "swap",
  weight: "45 920",
});

export const metadata: Metadata = {
  // 상대 주소(canonical·og:url·og:image)를 운영 주소 기준으로 푼다
  metadataBase: new URL(SITE_URL),
  title: { default: "나날", template: "%s · 나날" },
  description: "말로 던지면 일정·할 일·습관과 알림까지 정리되는 개인 비서",
  applicationName: "나날",
  appleWebApp: { capable: true, title: "나날", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning className={`${pretendard.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground">
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
