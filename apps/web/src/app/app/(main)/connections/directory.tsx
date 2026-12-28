import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/app/parts";
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { type CardStatus, type ConnectionCard, type ConnectionGroup } from "@/lib/connection-directory";
import { cn } from "@/lib/utils";

const DOT: Record<CardStatus["tone"], string> = { good: "bg-pw-good", warn: "bg-pw-warn", plain: "bg-pw-line" };
const TEXT: Record<CardStatus["tone"], string> = { good: "text-pw-good", warn: "text-pw-warn", plain: "text-pw-ink3" };

const LOOK = "h-full flex-nowrap rounded-pw-10 border-pw-line bg-pw-surface";

function Card({ card }: { card: ConnectionCard }) {
  const inside = (
    <>
      <ItemMedia>
        <Logo src={card.logo} alt="" />
      </ItemMedia>
      <ItemContent className="min-w-0 gap-0">
        <ItemTitle className="font-bold text-pw-ink">{card.name}</ItemTitle>
        <span className={cn("flex items-center gap-1.5 text-xs", card.status.tone !== "plain" && "font-semibold", TEXT[card.status.tone])}>
          {!card.soon && <span aria-hidden className={cn("size-1.5 rounded-full", DOT[card.status.tone])} />}
          {card.status.label}
        </span>
      </ItemContent>
    </>
  );
  return (
    <div role="listitem" className="min-w-0">
      {card.soon ? (
        <Item variant="outline" size="sm" className={LOOK}>
          {inside}
        </Item>
      ) : (
        <Item asChild variant="outline" size="sm" className={cn(LOOK, "no-underline hover:bg-pw-hl!")}>
          <Link href={`/app/connections?open=${card.id}`}>
            {inside}
            <ItemActions>
              <ChevronRight size={16} aria-hidden className="text-pw-ink3" />
            </ItemActions>
          </Link>
        </Item>
      )}
    </div>
  );
}

function Group({ group }: { group: ConnectionGroup }) {
  return (
    <section aria-labelledby={`group-${group.id}`} className="flex min-w-0 flex-col gap-2">
      <div>
        <h2 id={`group-${group.id}`} className="m-0 text-base font-extrabold text-pw-ink">
          {group.title}
        </h2>
        {group.note && <p className="m-0 text-sm text-pw-ink2">{group.note}</p>}
      </div>
      <ItemGroup aria-labelledby={`group-${group.id}`} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {group.cards.map((c) => (
          <Card key={c.id} card={c} />
        ))}
      </ItemGroup>
    </section>
  );
}

/** Every tool the company can connect, grouped, each opening its own page. Every group has its own row, and every card is the same size however many it holds. */
export function Directory({ groups }: { groups: ConnectionGroup[] }) {
  return groups.map((g) => <Group key={g.id} group={g} />);
}
