import type { Metadata } from "next";
import { ClientOnly } from "@/components/shell/client-only";
import { TodayScreen } from "@/components/today/today-screen";

export const metadata: Metadata = { title: "오늘" };

export default function TodayPage() {
  return (
    <ClientOnly>
      <TodayScreen />
    </ClientOnly>
  );
}
