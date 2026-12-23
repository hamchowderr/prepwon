import Link from "next/link";
import { secondaryAction } from "./parts";

/** Shown in place of a practice call that cannot start: its report is still being made, or practice calls are off. */
export function PracticeClosed({ waiting = false, back }: { waiting?: boolean; back: { href: string; label: string } }) {
  return (
    <main id="main" className="mx-auto flex min-h-svh max-w-xl flex-col items-start justify-center gap-4 p-6">
      <h1 className="m-0 font-serif text-3xl text-pw-ink">{waiting ? "The Report Is Not Ready Yet" : "Practice Calls Are Not Available"}</h1>
      <p className="m-0 text-pw-ink2">
        {waiting
          ? "The owner you practice with comes from the report. Practice opens once it is ready."
          : "The practice call service did not answer. Try again in a moment."}
      </p>
      <Link href={back.href} className={secondaryAction}>
        {back.label}
      </Link>
    </main>
  );
}
