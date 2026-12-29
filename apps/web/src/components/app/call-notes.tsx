import { stepLines } from "@prepwon/domain";
import type { CallNotes } from "@/lib/server/call-notes";
import { PlanWords } from "./plan-words";
import { Chip, Panel, PanelHead, secondaryAction } from "./parts";
import { ProposeTimes } from "./propose-times";
import { RealCallPlayer } from "./real-call-sound";
import { Refresh } from "./refresh";
import { SidePanel } from "./side-panel";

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

/** The notes written from the call's recording, on its report: the summary and next steps, the rest beside the page. The recording plays from here until there is a review to play it from. */
export function CallNotesPanel({
  notes,
  open,
  wrongCall,
}: {
  notes: CallNotes;
  /** Who to write to when the call ended with no next step. */
  open: { name: string; email: string | null } | null;
  /** Moves the recording to another call, when it can be. */
  wrongCall: React.ReactNode;
}) {
  const s = STATUS[notes.status];
  const n = notes.notes;
  const more = !!n && !!(notes.plan || n.booked || n.goal || n.problems.length || stepLines(n.afterYes).length || n.example || n.tried || n.agreed.length || n.openQuestions.length);
  return (
    <Panel aria-labelledby="call-notes-title" className="flex min-w-0 flex-col">
      <PanelHead id="call-notes-title" title="Call Notes" aside={<Chip tone={s.tone}>{s.label}</Chip>} />
      <div className="flex grow flex-col gap-4 px-4 pb-5 sm:px-5">
        {notes.status === "transcribing" || notes.status === "writing" ? (
          <>
            <Refresh seconds={5} />
            <p className="m-0 text-sm text-pw-ink2">
              {notes.typed ? "Prepwon is writing the notes and the page for your prospect from what you typed." : `The ${!notes.recorded && notes.lines.length ? "transcript" : "recording"} is being turned into notes.`} They show here when they are ready.
            </p>
          </>
        ) : null}
        {notes.status === "failed" && <p className="m-0 text-sm text-pw-ink2">{notes.error ?? "The notes could not be written from this call."}</p>}
        {!notes.review?.content && <RealCallPlayer />}
        {n && (
          <>
            <p className="m-0 text-sm text-pw-ink">
              {n.summary}{" "}
              {n.decider && (
                <span className="text-pw-ink2">
                  <strong className="text-pw-ink">Also Decides:</strong> {n.decider}
                </span>
              )}
            </p>
            <List title="Next Steps" items={n.nextSteps.map((x) => `${x.owner === "rep" ? "You" : "Them"}: ${x.step}${x.when ? ` (${x.when})` : ""}`)} />
          </>
        )}
        {(more || open || wrongCall || notes.crm === "written") && (
          <div className="mt-auto flex flex-wrap items-center gap-3">
            {more && (
              <SidePanel
                title="Call Notes"
                trigger={
                  <button type="button" className={secondaryAction}>
                    Read All Notes
                  </button>
                }
              >
                {n.goal && (
                  <p className="m-0 text-sm text-pw-ink2">
                    <strong className="text-pw-ink">Goal:</strong> {n.goal}
                  </p>
                )}
                {n.booked && (
                  <p className="m-0 text-sm break-words text-pw-ink2">
                    <strong className="text-pw-ink">What Made Them Book:</strong> “{n.booked}”
                  </p>
                )}
                <List title="Problems They Described" items={n.problems} />
                {n.example && (
                  <div>
                    <h3 className="m-0 mb-1 text-sm font-bold text-pw-ink">A Time It Happened</h3>
                    <p className="m-0 text-sm break-words text-pw-ink2">“{n.example}”</p>
                  </div>
                )}
                {n.tried && (
                  <div>
                    <h3 className="m-0 mb-1 text-sm font-bold text-pw-ink">What They Tried Before</h3>
                    <p className="m-0 text-sm break-words text-pw-ink2">“{n.tried}”</p>
                  </div>
                )}
                {notes.plan && (
                  <div>
                    <h3 className="m-0 mb-1 text-sm font-bold text-pw-ink">How The Plan Sounded</h3>
                    <PlanWords plan={notes.plan} className="text-sm text-pw-ink2" />
                  </div>
                )}
                <List title="Before They Can Start" items={stepLines(n.afterYes)} />
                <List title="Agreed" items={n.agreed} />
                <List title="Still Open" items={n.openQuestions} />
              </SidePanel>
            )}
            {open && <ProposeTimes {...open} />}
            {wrongCall}
            {notes.crm === "written" && <Chip>Saved To CRM</Chip>}
          </div>
        )}
      </div>
    </Panel>
  );
}
