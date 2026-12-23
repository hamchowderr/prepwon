"use client";

import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { primaryAction } from "./parts";

/** Picks which of the agency's sub-accounts Prepwon works on, by name. */
export function SubAccountPicker({ action, choices, current }: { action: (form: FormData) => Promise<void>; choices: { id: string; name: string }[]; current?: string }) {
  const [picked, setPicked] = useState(current ?? "");
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <Select name="subAccount" value={picked} onValueChange={setPicked}>
        <SelectTrigger aria-label="Sub-Account" className="min-h-10 w-full max-w-full sm:w-72">
          <SelectValue placeholder="Choose a sub-account" />
        </SelectTrigger>
        <SelectContent position="popper">
          {choices.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <button type="submit" className={primaryAction} disabled={!picked || picked === current}>
        Use This Sub-Account
      </button>
    </form>
  );
}
