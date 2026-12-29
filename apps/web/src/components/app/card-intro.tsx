import type { LucideIcon } from "lucide-react";

/** What a card with nothing in it yet is for, in the middle of the room it shares with the cards beside it. */
export function CardIntro({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <div className="flex grow items-center gap-4">
      <span className="flex size-11 flex-none items-center justify-center rounded-pw-10 bg-pw-hl text-pw-accent">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="m-0 min-w-0 text-sm text-pw-ink2">{children}</p>
    </div>
  );
}
