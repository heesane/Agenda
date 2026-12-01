import type { Metadata } from "next";
import { ClientOnly } from "@/components/shell/client-only";
import { SettingsScreen } from "@/components/settings/settings-screen";

export const metadata: Metadata = { title: "설정" };

export default function SettingsPage() {
  return (
    <ClientOnly>
      <SettingsScreen />
    </ClientOnly>
  );
}
