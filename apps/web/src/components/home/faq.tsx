import { Faq, type Question } from "@/components/site/faq";

const QUESTIONS: Question[] = [
  {
    q: "Where Does the Research Come From?",
    a: "Their website, reviews and listings, your booking form, and what usually goes wrong in their industry. Each finding names its source, and what can't be found becomes a question for the call.",
  },
  {
    q: "Does the Prospect See the AI?",
    a: "They see a notetaker named after you. Its camera shows only the numbers they gave you.",
  },
  {
    q: "Do I Need a Credit Card?",
    a: "No. Enter your company's website and your email, type the code we send, and nothing needs a card.",
  },
  {
    q: "Who Is It For?",
    a: "Automation and AI agencies: the builders who sell automations, voice agents and CRM setups to small businesses, whether you work alone or with a sales team.",
  },
];

export function HomeFaq() {
  return (
    <section className="[border-top:1px_solid_rgba(241,236,246,.10)] p-[110px_0]">
      <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[48px]">
        <h2 className="h2 text-[52px] max-[760px]:text-[42px]">
          Good Questions.
          <br />
          <span>Plain Answers.</span>
        </h2>
        <Faq tone="night" questions={QUESTIONS} />
      </div>
    </section>
  );
}
