"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface ConnectionSection {
  id: string;
  title: string;
  /** What is connected, e.g. "1 Connected" or "Not Connected". */
  status: string;
  /** Whether something in the section needs the rep's attention. */
  attention?: boolean;
  content: React.ReactNode;
}

/**
 * Connections, one section at a time: a list of sections on the left (a grid
 * above the content on phones, two then three), each with what is connected. The open section
 * is kept in the address so a reload or a sign-in coming back lands on it.
 */
export function ConnectionSections({ sections, initial }: { sections: ConnectionSection[]; initial: string }) {
  const [open, setOpen] = useState(initial);
  const choose = (id: string) => {
    setOpen(id);
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("section", id);
    window.history.replaceState(null, "", url);
  };
  return (
    <Tabs
      value={open}
      onValueChange={choose}
      orientation="vertical"
      className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start"
    >
      <TabsList
        aria-label="Connection Sections"
        className="grid h-auto w-full grid-cols-6 gap-1 rounded-pw-14 bg-pw-panel p-1.5 lg:sticky lg:top-4 lg:grid-cols-1"
      >
        {sections.map((s) => (
          <TabsTrigger
            key={s.id}
            value={s.id}
            className="col-span-2 flex h-auto w-full flex-col items-start gap-0 rounded-pw-10 px-3 py-2 text-left whitespace-normal text-pw-ink2 nth-[-n+2]:col-span-3 lg:col-span-1 lg:nth-[-n+2]:col-span-1 data-[state=active]:bg-pw-surface data-[state=active]:text-pw-ink data-[state=active]:shadow-none dark:data-[state=active]:border-transparent"
          >
            <span className="text-sm font-bold">{s.title}</span>
            <span className={s.attention ? "text-xs font-semibold text-pw-warn" : "text-xs font-normal text-pw-ink3"}>{s.status}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {sections.map((s) => (
        <TabsContent key={s.id} value={s.id} className="mt-0 flex min-w-0 flex-col gap-5">
          {s.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
