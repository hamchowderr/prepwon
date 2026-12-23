import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** A heading's text after its icon. `badge` is the icon's background and colour. */
export function IconTitle({ icon: Icon, badge, children }: { icon: LucideIcon; badge: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <span className={cn("inline-flex size-6 flex-none items-center justify-center rounded-pw-6", badge)}>
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
      {children}
    </span>
  );
}
