import type { Metadata } from "next";
import type { ReactNode } from "react";
import { assistantName } from "@/features/assistant/messages";

export const metadata: Metadata = { title: `${assistantName} · Tedalink` };

export default function AssistantLayout({ children }: { children: ReactNode }) {
  return children;
}
