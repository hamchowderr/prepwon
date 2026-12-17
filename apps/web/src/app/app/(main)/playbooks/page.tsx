import type { Metadata } from "next";
import { PlaybooksView } from "./playbooks-view";

export const metadata: Metadata = { title: "Playbooks" };

export default function PlaybooksPage() {
  return <PlaybooksView />;
}
