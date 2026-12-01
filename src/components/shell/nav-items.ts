import { CalendarDays, CircleCheckBig, MessageCircle, Settings } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/today", label: "오늘", icon: CircleCheckBig, shortcut: "1" },
  { href: "/calendar", label: "캘린더", icon: CalendarDays, shortcut: "2" },
  { href: "/chat", label: "채팅", icon: MessageCircle, shortcut: "3" },
  { href: "/settings", label: "설정", icon: Settings, shortcut: "4" },
] as const;
