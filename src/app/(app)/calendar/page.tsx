import type { Metadata } from "next";
import { ClientOnly } from "@/components/shell/client-only";
import { CalendarScreen } from "@/components/calendar/calendar-screen";

export const metadata: Metadata = { title: "캘린더" };

export default function CalendarPage() {
  return (
    <ClientOnly>
      <CalendarScreen />
    </ClientOnly>
  );
}
