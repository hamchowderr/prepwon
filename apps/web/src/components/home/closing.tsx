import Link from "next/link";

/** Closing call to action; `secondary` is the second button (defaults to How It Works). */
export function Closing({
  secondary = { href: "/product", label: "See How It Works" },
}: {
  secondary?: { href: string; label: string };
}) {
  return (
    <section className="relative overflow-hidden bg-[radial-gradient(50%_70%_at_50%_100%,rgba(242,184,154,.22),transparent_70%)] p-[150px_0_120px]">
      <div className="w flex flex-col items-center gap-[28px] text-center">
        <h2 className="h2 text-[84px] tracking-[-0.055em] max-[760px]:text-[48px]">
          Your Next Client Is
          <br />
          <span className="italic">Already on Your Calendar.</span>
        </h2>
        <div className="flex flex-wrap justify-center gap-[12px]">
          <Link href="/start" className="b bp text-[#1e2033]">
            Start Free <span aria-hidden="true">→</span>
          </Link>
          <Link href={secondary.href} className="b bg">
            {secondary.label}
          </Link>
        </div>
        <p className="ml m-0 text-[11px]">No Credit Card · No Password</p>
      </div>
    </section>
  );
}
