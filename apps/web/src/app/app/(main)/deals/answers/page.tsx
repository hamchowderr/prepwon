import { answerStore } from "@prepwon/db";
import { answersByKind, type CallPushback, PUSHBACKS, STAGE_NAMES, type TeamAnswers } from "@prepwon/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { Pager } from "@/components/app/pager";
import { Chip, PageTitle, Panel, PanelHead, pageFrame, secondaryAction } from "@/components/app/parts";
import { pageOf } from "@/lib/paging";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { STAGE_TONES } from "@/lib/stage";
import { cn } from "@/lib/utils";
import { clearAnswer, saveAnswer } from "./actions";

export const metadata: Metadata = { title: "Answers That Worked" };
export const dynamic = "force-dynamic";

/** Replies shown at a time: as tall as a list of nine kinds beside them. */
const REPLIES_A_PAGE = 3;

type Query = { kind?: string; page?: string };
type Kinds = ReturnType<typeof answersByKind>;

/**
 * What owners said instead of yes on the company's calls, by kind, with the
 * rep's reply and how the deal went. A reply saved here is what the live panel
 * shows the next time that kind comes up.
 */
export default async function AnswersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const { org } = await requireOrg();
  const { control } = await services();
  const store = answerStore(await control.openOrgDb(org.id));
  const [pushbacks, answers] = await Promise.all([store.pushbacks(), store.answers()]);
  const kinds = answersByKind(pushbacks);
  return (
    <div className={pageFrame}>
      <PageTitle
        title="Answers That Worked"
        lede="What owners pushed back with, what was said to it, and how the deal went."
        aside={
          <Link href="/app/deals" className={secondaryAction}>
            Back To Deals
          </Link>
        }
      />
      {kinds.length === 0 ? <NothingYet /> : <Answers kinds={kinds} answers={answers} query={query} />}
    </div>
  );
}

function NothingYet() {
  return (
    <Panel>
      <div className="flex flex-col items-start gap-3 p-5">
        <p className="m-0 text-[0.9375rem] font-semibold text-pw-ink">No Pushbacks Yet</p>
        <p className="m-0 max-w-[40rem] text-sm text-pw-ink2">When an owner holds back on a call, their words and the reply show here once the call is reviewed.</p>
        <Link href="/app/calls" className={secondaryAction}>
          Open Your Calls
        </Link>
      </div>
    </Panel>
  );
}

function Answers({ kinds, answers, query }: { kinds: Kinds; answers: TeamAnswers; query: Query }) {
  const open = kinds.find((k) => k.kind === query.kind) ?? kinds[0]!;
  const { rows, ...page } = pageOf(open.heard, query.page, REPLIES_A_PAGE);
  const saved = answers[open.kind];
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Panel aria-labelledby="kinds-title">
        <PanelHead id="kinds-title" title="Pushbacks" />
        <ul aria-label="Pushbacks" className="m-0 list-none px-2 pb-2">
          {kinds.map((k) => (
            <li key={k.kind}>
              {/* On a phone the replies are under this list, so the link goes to them. */}
              <Link href={`?kind=${k.kind}#replies`} aria-current={k === open ? "true" : undefined} className={cn("flex min-h-11 flex-col justify-center rounded-pw-8 px-3 py-1.5 leading-tight no-underline hover:bg-pw-hl", k === open && "bg-pw-hl")}>
                <span className="text-sm font-semibold text-pw-ink">{PUSHBACKS[k.kind].name}</span>
                <span className="text-xs text-pw-ink2">
                  Heard {k.heard.length} {k.heard.length === 1 ? "time" : "times"} · {k.won} won
                  {answers[k.kind] && " · Your answer saved"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel id="replies" aria-labelledby="replies-title" className="flex min-w-0 flex-col">
        <PanelHead id="replies-title" title={PUSHBACKS[open.kind].name} />
        <div className="mx-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-pw-10 bg-pw-panel px-4 py-3 sm:mx-5" data-testid="in-use">
          <div className="min-w-0 flex-1 basis-60">
            <p className="m-0 text-xs font-bold text-pw-ink2">On The Live Panel · {saved ? "Your Team's Answer" : "Standard Question"}</p>
            <p className="m-0 mt-0.5 font-serif text-lg leading-snug break-words text-pw-ink">“{saved ?? PUSHBACKS[open.kind].ask}”</p>
          </div>
          {saved && (
            <form action={clearAnswer}>
              <input type="hidden" name="kind" value={open.kind} />
              <button type="submit" className={secondaryAction}>
                Use The Standard Question
              </button>
            </form>
          )}
        </div>
        <ul aria-label="Replies" className="m-0 list-none px-4 pt-1 pb-2 sm:px-5">
          {rows.map((p) => (
            <Reply key={`${p.callId} ${p.line}`} p={p} saved={!!p.rep && p.rep === saved} />
          ))}
        </ul>
        <Pager of={page} param="page" query={{ kind: open.kind }} label="Replies" />
      </Panel>
    </div>
  );
}

function Reply({ p, saved }: { p: CallPushback; saved: boolean }) {
  return (
    <li className="flex flex-col gap-2 border-t border-pw-line py-3 first:border-t-0">
      <div className="flex items-center justify-between gap-3">
        <Link href={`/app/report/${p.bookingId}`} className="min-w-0 truncate text-sm font-semibold text-pw-ink underline">
          {p.who}
          {p.at && (
            <>
              {" · "}
              <LocalTime iso={p.at} />
            </>
          )}
        </Link>
        <Chip tone={p.stage && p.stage !== "open" ? STAGE_TONES[p.stage] : undefined}>{p.stage ? STAGE_NAMES[p.stage] : "No Outcome Yet"}</Chip>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-[0.9375rem] break-words text-pw-ink2">
          <p className="m-0 line-clamp-2">
            <b className="text-pw-ink">Owner:</b> “{p.owner}”
          </p>
          <p className="m-0 line-clamp-3">
            <b className="text-pw-ink">Rep:</b> {p.rep ? <>“{p.rep}”</> : "No reply to it."}
          </p>
        </div>
        {saved ? (
          <Chip tone="good">Your Team&apos;s Answer</Chip>
        ) : (
          p.rep && (
            <form action={saveAnswer}>
              <input type="hidden" name="callId" value={p.callId} />
              <input type="hidden" name="line" value={p.line} />
              <button type="submit" className={secondaryAction}>
                Save As Our Answer
              </button>
            </form>
          )
        )}
      </div>
    </li>
  );
}
