import { CalendarDays, CircleCheckBig, ListChecks, MessageCircle, Settings } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/today", label: "오늘", icon: CircleCheckBig, shortcut: "1" },
  { href: "/calendar", label: "캘린더", icon: CalendarDays, shortcut: "2" },
  { href: "/lists", label: "목록", icon: ListChecks, shortcut: "3" },
  { href: "/chat", label: "채팅", icon: MessageCircle, shortcut: "4" },
  { href: "/settings", label: "설정", icon: Settings, shortcut: "5" },
] as const;
