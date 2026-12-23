import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/app/parts";
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { type CardStatus, type ConnectionCard, type ConnectionGroup, gridColumns } from "@/lib/connection-directory";
import { cn } from "@/lib/utils";

const DOT: Record<CardStatus["tone"], string> = { good: "bg-pw-good", warn: "bg-pw-warn", plain: "bg-pw-line" };
const TEXT: Record<CardStatus["tone"], string> = { good: "text-pw-good", warn: "text-pw-warn", plain: "text-pw-ink3" };
const COLUMNS = { 1: "", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3" } as const;

function Card({ card }: { card: ConnectionCard }) {
  return (
    <div role="listitem" className="min-w-0">
      <Item asChild variant="outline" size="sm" className="h-full flex-nowrap rounded-pw-10 border-pw-line bg-pw-surface no-underline hover:bg-pw-hl!">
        <Link href={`/app/connections?open=${card.id}`}>
          <ItemMedia>
            <Logo src={card.logo} alt="" />
          </ItemMedia>
          <ItemContent className="min-w-0 gap-0">
            <ItemTitle className="font-bold text-pw-ink">{card.name}</ItemTitle>
            <span className={cn("flex items-center gap-1.5 text-xs", card.status.tone !== "plain" && "font-semibold", TEXT[card.status.tone])}>
              <span aria-hidden className={cn("size-1.5 rounded-full", DOT[card.status.tone])} />
              {card.status.label}
            </span>
          </ItemContent>
          <ItemActions>
            <ChevronRight size={16} aria-hidden className="text-pw-ink3" />
          </ItemActions>
        </Link>
      </Item>
    </div>
  );
}

function Group({ group, columns, className }: { group: ConnectionGroup; columns: 1 | 2 | 3; className?: string }) {
  return (
    <section aria-labelledby={`group-${group.id}`} className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div>
        <h2 id={`group-${group.id}`} className="m-0 text-base font-extrabold text-pw-ink">
          {group.title}
        </h2>
        {group.note && <p className="m-0 text-sm text-pw-ink2">{group.note}</p>}
      </div>
      <ItemGroup aria-labelledby={`group-${group.id}`} className={cn("grid gap-2", COLUMNS[columns])}>
        {group.cards.map((c) => (
          <Card key={c.id} card={c} />
        ))}
      </ItemGroup>
    </section>
  );
}

/** Every tool the company can connect, grouped, each opening its own page. Two calendars and one payment tool share a row. */
export function Directory({ groups }: { groups: ConnectionGroup[] }) {
  const calendar = groups.find((g) => g.id === "calendar");
  const payments = groups.find((g) => g.id === "payments");
  const shared = calendar?.cards.length === 2 && payments?.cards.length === 1;
  const rest = shared ? groups.filter((g) => g !== calendar && g !== payments) : groups;
  return (
    <>
      {shared && (
        <div className="grid gap-4 lg:grid-cols-3 lg:items-end lg:gap-x-2">
          <Group group={calendar} columns={2} className="lg:col-span-2" />
          <Group group={payments} columns={1} />
        </div>
      )}
      {rest.map((g) => (
        <Group key={g.id} group={g} columns={gridColumns(g.cards.length)} />
      ))}
    </>
  );
}
