import { contactStore } from "@prepwon/db";
import { type Contact, contactStage, type ContactStage, DAILY_MESSAGES, DRAFT_KINDS, type DraftKind, draftFor, followUpDue, writeToday } from "@prepwon/domain";
import { Search, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Pager } from "@/components/app/pager";
import { PageTitle, Panel, PanelHead, pageFrame, secondaryAction } from "@/components/app/parts";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { pageOf } from "@/lib/paging";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { cn } from "@/lib/utils";
import { AddPeople } from "./add-people";
import { ContactRow, SortRow } from "./contact-row";
import { MessageRows } from "./messages";

export const metadata: Metadata = { title: "First Clients" };
export const dynamic = "force-dynamic";

type Query = { show?: string; find?: string; today?: string; people?: string };

const STAGES: { stage: ContactStage; name: string; none: string }[] = [
  { stage: "sort", name: "To Sort", none: "Everyone is sorted." },
  { stage: "write", name: "To Write", none: "Nobody is waiting for a first message." },
  { stage: "waiting", name: "No Reply Yet", none: "Nobody you wrote to is waiting on a reply." },
  { stage: "replied", name: "Replied", none: "When someone replies, mark it and they show here." },
];

/** People on one page: as tall as the two cards beside them. */
const PEOPLE_A_PAGE = 9;

const matches = (c: Contact, find: string) => [c.name, c.email, c.phone].some((v) => v?.toLowerCase().includes(find.toLowerCase()));

/** The people a member knows: who to write to today, the message for each group, and who replied. They send every message. */
export default async function FirstClientsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const { org, user } = await requireOrg();
  const { control } = await services();
  const store = contactStore(await control.openOrgDb(org.id), user.id);
  const [contacts, { about, drafts: own }] = await Promise.all([store.list(), store.messages()]);
  if (contacts.length === 0) return <NoPeople />;

  const now = new Date();
  const drafts = Object.fromEntries(DRAFT_KINDS.map((k) => [k, own[k] ?? draftFor(k, about)])) as Record<DraftKind, string>;
  const { done, next } = writeToday(contacts, now);
  const { rows: today, ...todayPage } = pageOf(next, query.today);

  const count = (stage: ContactStage) => contacts.filter((c) => contactStage(c) === stage).length;
  const shown = STAGES.find((s) => s.stage === query.show) ?? STAGES.find((s) => count(s.stage) > 0)!;
  const find = String(query.find ?? "").trim();
  // A search looks through everyone, so nobody has to remember where a person stands.
  const { rows: people, ...peoplePage } = pageOf(contacts.filter((c) => (find ? matches(c, find) : contactStage(c) === shown.stage)), query.people, PEOPLE_A_PAGE);

  return (
    <div className={pageFrame}>
      <PageTitle title="First Clients" lede="Start with people you know, and ask who they know. You send every message yourself." aside={<AddPeople />} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel aria-labelledby="today-title">
            <PanelHead id="today-title" title="Write Today" aside={`${done} of ${DAILY_MESSAGES} written`} />
            {today.length === 0 ? (
              <p className="m-0 px-4 pb-4 text-sm text-pw-ink2 sm:px-5">{nobodyToday(done, count("sort"))}</p>
            ) : (
              <ul className="m-0 list-none px-2 pb-2 sm:px-3" aria-label="Write Today">
                {today.map((c) => (
                  <li key={c.id} className="border-t border-pw-line">
                    <ContactRow contact={c} due={followUpDue(c, now)} drafts={drafts} />
                  </li>
                ))}
              </ul>
            )}
            <Pager of={todayPage} param="today" query={query} label="Write Today" />
          </Panel>
          <MessageRows about={about} drafts={drafts} own={DRAFT_KINDS.filter((k) => own[k])} />
        </div>

        <Panel aria-labelledby="people-title" className={cn("flex flex-col", peoplePage.total > PEOPLE_A_PAGE && "lg:self-stretch")}>
          <PanelHead id="people-title" title="Your People" aside={contacts.length.toLocaleString("en-US")} />
          <div className="flex flex-col gap-2 px-4 pb-3 sm:px-5">
            <nav aria-label="Show" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {STAGES.map(({ stage, name }) => {
                const on = !find && stage === shown.stage;
                return (
                  <Link
                    key={stage}
                    href={`?show=${stage}`}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={cn("flex min-h-9 items-center justify-center gap-1.5 rounded-pw-8 border border-pw-line px-1 text-[0.8125rem] font-semibold whitespace-nowrap no-underline", on ? "bg-pw-hl text-pw-ink" : "text-pw-ink2 hover:text-pw-ink")}
                  >
                    {name} <span className="text-pw-ink3 tabular-nums">{count(stage)}</span>
                  </Link>
                );
              })}
            </nav>
            <form role="search" className="flex gap-2">
              <Input key={find} name="find" defaultValue={find} aria-label="Find Someone" placeholder="Find someone by name or email" className="min-h-10 min-w-0 flex-1 border-pw-line" />
              <button type="submit" aria-label="Find" className={cn(secondaryAction, "w-10 px-0")}>
                <Search className="size-4" aria-hidden="true" />
              </button>
            </form>
          </div>
          {people.length === 0 ? (
            <p className="m-0 px-4 pb-4 text-sm text-pw-ink2 sm:px-5">{find ? `Nobody matches “${find}”.` : shown.none}</p>
          ) : (
            <ul className="m-0 flex-1 list-none px-2 pb-2 sm:px-3" aria-label="Your People">
              {people.map((c) => (
                <li key={c.id} className="border-t border-pw-line">
                  {contactStage(c) === "sort" ? <SortRow contact={c} drafts={drafts} /> : <ContactRow contact={c} due={followUpDue(c, now)} drafts={drafts} />}
                </li>
              ))}
            </ul>
          )}
          <Pager of={peoplePage} param="people" query={query} label="Your People" />
        </Panel>
      </div>
    </div>
  );
}

function nobodyToday(done: number, unsorted: number): string {
  if (done >= DAILY_MESSAGES) return `You wrote to ${done} people. The next ones show tomorrow.`;
  if (unsorted > 0) return "Say how close a few people are, and they show here with a message to send.";
  return "Nobody to write to right now. A follow-up shows ten days after a message with no reply.";
}

function NoPeople() {
  return (
    <div className={pageFrame}>
      <Empty className="gap-4 border border-solid border-pw-line bg-pw-surface p-5 md:p-8">
        <EmptyHeader className="max-w-[36rem] gap-1">
          <EmptyMedia variant="icon">
            <Users />
          </EmptyMedia>
          <EmptyTitle className="font-serif text-2xl text-pw-ink">
            <h1 className="m-0 font-[inherit] text-[inherit]">Find Your First Client</h1>
          </EmptyTitle>
          <EmptyDescription className="text-pw-ink2">
            A first client often comes from someone you know, or someone they know. Add your contacts, say how close each person is, and Prepwon drafts what to send. You send every message yourself.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="max-w-none">
          <AddPeople />
          <p className="m-0 max-w-[36rem] text-center text-xs text-pw-ink3">
            Use a CSV from Google, Outlook or LinkedIn, or a .vcf from your phone or iCloud. Only you see your people, and Prepwon never researches them.
          </p>
        </EmptyContent>
      </Empty>
    </div>
  );
}
