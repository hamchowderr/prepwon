import Link from "next/link";
import { SITE_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

export type Tone = "night" | "day";

/** The check-mark tile and wordmark. */
export function Logo({
  tone,
  className,
  wordClassName,
}: {
  tone: Tone;
  className?: string;
  wordClassName?: string;
}) {
  const night = tone === "night";
  return (
    <Link
      href={SITE_URL}
      aria-label="prepwon home"
      className={cn(
        "flex items-center gap-[10px] no-underline",
        night ? "text-[#f3efe7]" : "text-[#1e2033]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex flex-none items-center justify-center rounded-[8px]",
          night
            ? "h-[28px] w-[28px] bg-[linear-gradient(160deg,#4a5288,#2c3258)] [box-shadow:inset_0_1px_0_rgba(255,255,255,.2)]"
            : "h-[30px] w-[30px] bg-[#3b426d]",
        )}
      >
        <svg
          width={night ? 16 : 18}
          height={night ? 16 : 18}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#f2b89a"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12.5l4.5 4.5L19 7" />
        </svg>
      </span>
      <span
        className={cn(
          "font-serif",
          night ? "text-[23px] tracking-[-0.03em]" : "text-[26px] font-semibold tracking-[-0.01em]",
          wordClassName,
        )}
      >
        prepwon
      </span>
    </Link>
  );
}
