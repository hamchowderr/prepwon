import { Faq, type Question } from "@/components/site/faq";

const QUESTIONS: Question[] = [
  {
    q: "Where does the research come from?",
    a: "Their website, reviews and listings, your booking form, and what usually goes wrong in their industry. Each finding names its source, and what can't be found becomes a question for the call.",
  },
  {
    q: "Does the prospect see the AI?",
    a: "They see a notetaker named after you. Its camera shows only the numbers they gave you.",
  },
  {
    q: "Do I need a credit card?",
    a: "No. Enter your company's website and work email, type the code we send, and your first briefs need no card.",
  },
  {
    q: "Do I need my own AI or notetaker accounts?",
    a: "No. Research, AI and the notetaker are part of your plan.",
  },
  {
    q: "Who is it for?",
    a: "Agencies and consultants, founder-led businesses, small sales teams, and advisors or chambers who meet many owners.",
  },
];

export function HomeFaq() {
  return (
    <section className="[border-top:1px_solid_rgba(241,236,246,.10)] p-[110px_0]">
      <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[48px]">
        <h2 className="h2 text-[52px] max-[760px]:text-[42px]">
          Good questions.
          <br />
          <span>Plain answers.</span>
        </h2>
        <Faq tone="night" questions={QUESTIONS} />
      </div>
    </section>
  );
}
