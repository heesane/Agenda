"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const ORDER = ["system", "light", "dark"] as const;
const LABEL = { system: "시스템 테마", light: "밝은 테마", dark: "어두운 테마" } as const;
const subscribe = () => () => {};

export function ThemeToggle() {
  const { theme = "system", setTheme } = useTheme();
  // 서버에서는 테마를 모르므로 마운트 뒤에만 아이콘을 그린다
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  // 마운트 전에는 서버와 같은 값("system")으로 그려 수화(hydration) 불일치를 막는다
  const current = mounted && (ORDER as readonly string[]).includes(theme) ? (theme as (typeof ORDER)[number]) : "system";
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
  const Icon = current === "dark" ? Moon : current === "light" ? Sun : Monitor;
  return (
    <Button variant="ghost" size="icon-sm" aria-label={`${LABEL[current]} (눌러서 ${LABEL[next]})`} title={LABEL[current]} onClick={() => setTheme(next)}>
      <Icon />
    </Button>
  );
}
