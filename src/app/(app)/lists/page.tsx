import type { Metadata } from "next";
import { ListsScreen } from "@/components/lists/lists-screen";
import { ClientOnly } from "@/components/shell/client-only";

export const metadata: Metadata = { title: "목록" };

export default function ListsPage() {
  return (
    <ClientOnly>
      <ListsScreen />
    </ClientOnly>
  );
}
