import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import type { Tone } from "./logo";

export type Question = { q: string; a: React.ReactNode };

/** Question list with plus / minus marks, styled for the Night or Day pages. */
export function Faq({
  tone,
  questions,
  defaultOpen,
}: {
  tone: Tone;
  questions: Question[];
  defaultOpen?: string;
}) {
  const night = tone === "night";
  return (
    <Accordion type="multiple" defaultValue={defaultOpen ? [defaultOpen] : []}>
      {questions.map(({ q, a }) => (
        <AccordionItem
          key={q}
          value={q}
          className={
            night ? "[border-bottom:1px_solid_rgba(241,236,246,.10)]" : "[border-bottom:1px_solid_#d9d4e6]"
          }
        >
          <AccordionTrigger
            className={cn(
              "group cursor-pointer rounded-none hover:no-underline [&>svg]:hidden",
              night
                ? "items-center py-[22px] text-[18px] font-normal text-[#f3efe7]"
                : "items-center py-[20px] text-[17px] font-extrabold text-[#1e2033]",
            )}
          >
            {q}
            <span
              aria-hidden="true"
              className={cn(
                "text-[22px] leading-none",
                night ? "text-[#f2b89a]" : "font-medium text-[#1e2033]",
              )}
            >
              <span className="group-data-[state=open]:hidden">+</span>
              <span className="hidden group-data-[state=open]:inline">&minus;</span>
            </span>
          </AccordionTrigger>
          <AccordionContent
            className={
              night
                ? "pb-[22px] text-[15.5px] leading-[1.6] text-[#9a96aa]"
                : "pb-[20px] text-[16px] leading-[1.6] text-[#5e5c6e]"
            }
          >
            {a}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
