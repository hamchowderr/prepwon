"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SETTINGS_TABS, type SettingsTab } from "@/lib/settings-tabs";

/** Settings one part at a time; the open tab is kept in the address so a reload lands on it. */
export function SettingsTabs({ initial, panels }: { initial: SettingsTab; panels: Record<SettingsTab, React.ReactNode> }) {
  const [open, setOpen] = useState<SettingsTab>(initial);
  const choose = (id: string) => {
    setOpen(id as SettingsTab);
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url);
  };
  return (
    <Tabs value={open} onValueChange={choose} className="flex flex-col gap-5">
      <TabsList aria-label="Settings" className="grid w-full grid-cols-2 gap-1 rounded-pw-14 bg-pw-panel p-1.5 group-data-[orientation=horizontal]/tabs:h-auto lg:flex lg:w-fit">
        {SETTINGS_TABS.map((t) => (
          <TabsTrigger
            key={t.id}
            value={t.id}
            className="rounded-pw-10 px-4 last:odd:col-span-2 py-2 text-sm font-bold text-pw-ink2 data-[state=active]:bg-pw-surface data-[state=active]:text-pw-ink data-[state=active]:shadow-none"
          >
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {SETTINGS_TABS.map((t) => (
        <TabsContent key={t.id} value={t.id} className="mt-0 flex min-w-0 flex-col gap-5">
          {panels[t.id]}
        </TabsContent>
      ))}
    </Tabs>
  );
}
