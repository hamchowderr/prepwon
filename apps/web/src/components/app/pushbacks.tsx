import { PUSHBACKS, type ReviewedPushback } from "@prepwon/domain";

/** One time the owner held back: what they said, the rep's reply, and the question to ask back. `rep` is what the reader calls the rep. */
export function PushbackWords({ pushback: { kind, owner, rep: reply }, rep, children }: { pushback: ReviewedPushback; rep: "You" | "Rep"; children?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 text-[0.9375rem] break-words text-pw-ink2">
      <h3 className="m-0 text-sm font-bold text-pw-ink">{PUSHBACKS[kind].name}</h3>
      <p className="m-0">
        <b className="text-pw-ink">Owner:</b> “{owner}”
      </p>
      <p className="m-0">
        <b className="text-pw-ink">{rep}:</b> {reply ? <>“{reply}”</> : "No reply to it."}
      </p>
      <p className="m-0">
        Ask back: <span className="font-serif text-lg text-pw-ink">“{PUSHBACKS[kind].ask}”</span>
      </p>
      {children}
    </div>
  );
}
