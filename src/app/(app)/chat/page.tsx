import type { Metadata } from "next";
import { ClientOnly } from "@/components/shell/client-only";
import { ChatScreen } from "@/components/chat/chat-screen";

export const metadata: Metadata = { title: "채팅" };

export default function ChatPage() {
  return (
    <ClientOnly>
      <ChatScreen />
    </ClientOnly>
  );
}
