import { NUMBER_KEYS, NUMBER_QUESTIONS, type Report, WHO_ELSE } from "@prepwon/domain";
import { NUMBER_NAMES } from "@/lib/levers";
import { NEXT_CALL } from "@/lib/sample";
import type { BookedCall } from "@/lib/server/calls";

const fact = (field: string, label: string, value: string) => ({ field, label, value, source: null, quote: null });

const REPORT: Report = {
  version: 1,
  prospect: { name: NEXT_CALL.contact, email: NEXT_CALL.email, website: `https://${NEXT_CALL.website}` },
  company: { name: NEXT_CALL.business, domain: NEXT_CALL.website, description: "A family flooring contractor that sells, installs and refinishes floors in homes." },
  industry: "Flooring",
  facts: [
    fact("services", "Services", "Hardwood, LVP, tile, refinishing"),
    fact("location", "Location", "Boise, Meridian, Nampa"),
    fact("rating", "Rating And Reviews", "4.6 on Google, 38 reviews"),
    fact("google_ads", "Google Ads", "Running, and the ads show only a phone number"),
    fact("tools_used", "Tools They Use", "WordPress, Google Ads tag, Meta Pixel, call tracking"),
    fact("hiring", "Hiring", "An estimator"),
  ],
  notFound: ["Online Booking", "Reply Speed"],
  problems: [
    {
      lever: "conv",
      problem: "Calls during jobs may go to voicemail and wait a day.",
      quote: "Leave a message and we'll call you back within 24 hours.",
      source: "",
      ask: "When you are on a job and the phone rings, what happens to that call?",
      basis: "business",
    },
    {
      lever: "leads",
      problem: "Finished jobs may not be turning into reviews.",
      quote: "4.6 stars, 38 reviews",
      source: "",
      ask: "After a floor is done, how do you ask for a review?",
      basis: "business",
    },
  ],
  questions: [
    { from: "limit", ask: "If ten estimates said yes this week, how soon could a crew start?", why: "Shows whether crews or signed jobs are the limit." },
    { from: "research", ask: "When you are on a job and the phone rings, what happens to that call?", why: "Calls during jobs may go to voicemail and wait a day." },
    { from: "research", ask: "After a floor is done, how do you ask for a review?", why: "Finished jobs may not be turning into reviews." },
    { from: "usual", ask: "What happens to the estimates that go quiet?", why: "Estimates can go quiet with nobody set to go back to them." },
    { from: "usual", ask: "Of the last ten people who asked for an estimate, how many got a visit?", why: "Asking for an estimate and getting a visit are often counted as one." },
  ],
  whoElse: WHO_ELSE,
  focus: { lever: "conv", name: "Conversion", gain: 41600, playbook: "Flooring", source: "Sample" },
  fixes: [{ id: "text-back", name: "Missed-Call Text Back", lever: "conv", price: 1500 }],
  numbersToAsk: NUMBER_KEYS.map((lever) => ({ lever, name: NUMBER_NAMES[lever], question: NUMBER_QUESTIONS[lever] })),
  notes: [],
};

/** A made-up booked call, shown in the same view as a real one until the org has a booking. */
export function sampleReportCall(now: number): BookedCall {
  const startsAt = new Date(now + 60 * 60 * 1000).toISOString();
  return {
    bookingId: "sample",
    prospect: REPORT.prospect,
    meetingUrl: null,
    startsAt,
    cancelledAt: null,
    over: false,
    report: { status: "ready", content: REPORT },
    // The call id is the address of the sample live call.
    bot: { callId: "sample", status: "scheduled", joinAt: startsAt, note: null },
  };
}
