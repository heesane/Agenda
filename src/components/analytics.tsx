"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { analyticsPage } from "@/lib/analytics";

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

function gtag(command: "set", fields: object): void;
function gtag(command: "event" | "consent", name: string, fields: object): void;
function gtag() {
  // eslint-disable-next-line prefer-rest-params -- Google 태그는 명령을 arguments 객체로 읽는다.
  (window.dataLayer ??= []).push(arguments);
}

export function Analytics() {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || navigator.doNotTrack === "1") return;
    const page = analyticsPage(new URL(window.location.href));
    if (!page) {
      previous.current = null;
      return;
    }
    if (previous.current === page.page_location) return;

    const referrer = previous.current ?? (document.referrer ? new URL(document.referrer).origin : "");
    previous.current = page.page_location;
    const fields = { ...page, page_referrer: referrer };
    gtag("set", fields);
    if (!document.getElementById("nanal-gtm")) {
      gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
      window.dataLayer?.push({ "gtm.start": Date.now(), event: "gtm.js" });
      const script = document.createElement("script");
      script.id = "nanal-gtm";
      script.async = true;
      script.src = "https://www.googletagmanager.com/gtm.js?id=GTM-W8LVHQ8N";
      document.head.append(script);
    }
    gtag("event", "page_view", { ...fields, send_to: "G-1PG29SLHQS" });
  }, [pathname]);

  return null;
}
