import Link from "next/link";
import type { CallNotes, Notice } from "@/lib/server/call-notes";
import { LocalTime } from "./local-time";
import { Chip, Panel, PanelHead } from "./parts";
import { RealCallPlayer } from "./real-call-sound";
import { Refresh } from "./refresh";

const STATUS: Record<CallNotes["status"], { tone: "good" | "warn" | "plain" | "accent"; label: string }> = {
  transcribing: { tone: "plain", label: "Transcribing" },
  writing: { tone: "accent", label: "Writing" },
  ready: { tone: "good", label: "Ready" },
  failed: { tone: "warn", label: "Failed" },
};

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="m-0 mb-1 text-sm font-bold text-pw-ink">{title}</h3>
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm text-pw-ink2">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** The notes written from the call's recording, on its report. The recording plays from here until there is a review to play it from. */
export function CallNotesPanel({ notes }: { notes: CallNotes }) {
  const s = STATUS[notes.status];
  const n = notes.notes;
  const done = [notes.followUp === "drafted" && "Follow-Up Page Drafted", notes.crm === "written" && "Saved To CRM"].filter(Boolean) as string[];
  return (
    <Panel aria-labelledby="call-notes-title">
      <PanelHead id="call-notes-title" title="Call Notes" aside={<Chip tone={s.tone}>{s.label}</Chip>} />
      <div className="flex flex-col gap-4 px-4 pb-5 sm:px-5">
        {notes.status === "transcribing" || notes.status === "writing" ? (
          <>
            <Refresh seconds={5} />
            <p className="m-0 text-sm text-pw-ink2">
              {notes.typed ? "Prepwon is writing the notes and the page for your prospect from what you typed." : "The recording is being turned into notes."} They show here when they are ready.
            </p>
          </>
        ) : null}
        {notes.status === "failed" && <p className="m-0 text-sm text-pw-ink2">{notes.error ?? "The notes could not be written from this call."}</p>}
        {!notes.review?.content && <RealCallPlayer />}
        {n && (
          <>
            <p className="m-0 text-sm text-pw-ink">{n.summary}</p>
            {n.goal && (
              <p className="m-0 text-sm text-pw-ink2">
                <strong className="text-pw-ink">Goal:</strong> {n.goal}
              </p>
            )}
            <List title="Problems They Described" items={n.problems} />
            <List title="Agreed" items={n.agreed} />
            <List
              title="Next Steps"
              items={n.nextSteps.map((x) => `${x.owner === "rep" ? "You" : "Them"}: ${x.step}${x.when ? ` (${x.when})` : ""}`)}
            />
            <List title="Still Open" items={n.openQuestions} />
          </>
        )}
        {done.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {done.map((d) => (
              <Chip key={d} tone="plain">
                {d}
              </Chip>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

/** The rep's newest notices. */
export function NoticesPanel({ notices }: { notices: Notice[] }) {
  if (!notices.length) return null;
  return (
    <Panel aria-labelledby="notices-title">
      <PanelHead id="notices-title" title="Notices" />
      <ul className="m-0 flex list-none flex-col gap-2 px-4 pb-4 sm:px-5">
        {notices.map((x) => (
          <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            {x.link ? (
              <Link href={x.link} className="text-pw-ink underline-offset-2 hover:underline">
                {x.text}
              </Link>
            ) : (
              <span className="text-pw-ink">{x.text}</span>
            )}
            <span className="text-xs text-pw-ink3">
              <LocalTime iso={x.createdAt} />
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
