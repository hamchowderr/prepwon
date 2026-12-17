/**
 * Sample data for the app screens until the organisation has bookings. Every
 * screen that shows it says "Sample". Businesses use .example domains; the
 * services and numbers are the mockups' samples, not anyone's real offer.
 */

export type Platform = "Zoom" | "Google Meet" | "Microsoft Teams";

export interface SampleCall {
  id: string;
  time: string;
  business: string;
  contact: string;
  role: string;
  website: string;
  email: string;
  platform: Platform;
  bookedVia: string;
  status: string;
}

export const TODAY: SampleCall[] = [
  {
    id: "ridge",
    time: "10:30",
    business: "Ridge Flooring",
    contact: "Dana Ortiz",
    role: "Owner",
    website: "ridgeflooring.example",
    email: "dana@ridgeflooring.example",
    platform: "Zoom",
    bookedVia: "GoHighLevel",
    status: "in 12 min",
  },
  {
    id: "harbor",
    time: "1:00",
    business: "Harbor Dental Group",
    contact: "Sam Rivera",
    role: "Office manager",
    website: "harbordental.example",
    email: "sam@harbordental.example",
    platform: "Google Meet",
    bookedVia: "GoHighLevel",
    status: "Report Ready",
  },
  {
    id: "summit",
    time: "3:30",
    business: "Summit HVAC",
    contact: "Lee Park",
    role: "Owner",
    website: "summithvac.example",
    email: "lee@summithvac.example",
    platform: "Microsoft Teams",
    bookedVia: "Calendly",
    status: "Report Ready",
  },
];

export const NEXT_CALL = TODAY[0]!;

export interface Lever {
  name: string;
  value: string;
  source: "Said" | "Est.";
  note: string;
  /** Share of the bar, 0 to 1. */
  fill: number;
  usual: string;
  question: string;
  yearly: string;
}

export const LEVERS: Lever[] = [
  {
    name: "Calls a month",
    value: "140",
    source: "Said",
    note: "Said on form",
    fill: 0.3,
    usual: "100",
    question: "How many calls and form fills come in a month?",
    yearly: "+$8,400/yr",
  },
  {
    name: "Close rate",
    value: "18%",
    source: "Est.",
    note: "Estimate · weakest",
    fill: 0.12,
    usual: "4 out of 10",
    question: "Out of 10 estimates, how many say yes?",
    yearly: "+$49,900/yr",
  },
  {
    name: "Jobs per customer",
    value: "1.1",
    source: "Est.",
    note: "Estimate",
    fill: 0.2,
    usual: "1.3",
    question: "How often does a customer come back for another job?",
    yearly: "+$6,200/yr",
  },
  {
    name: "Average job",
    value: "$2,800",
    source: "Said",
    note: "Price page",
    fill: 0.25,
    usual: "$4,200",
    question: "What does a typical floor job come to?",
    yearly: "+$11,800/yr",
  },
  {
    name: "Margin",
    value: "38%",
    source: "Est.",
    note: "Estimate",
    fill: 0.2,
    usual: "35%",
    question: "Of each dollar, what is left after materials and crew?",
    yearly: "+$4,100/yr",
  },
];

export const QUESTIONS = [
  {
    ask: "When a call comes in after five, who picks it up?",
    why: "Confirms the leak. Listen for: nobody, voicemail, my phone.",
  },
  {
    ask: "Of the people who leave a message, how many do you reach the next day?",
    why: "Gives the close rate on missed calls. Your estimate is 18%.",
  },
  {
    ask: "What does a typical floor job come to?",
    why: "Checks the $2,800 average from their price page.",
  },
];

export const SOURCES = [
  { fact: "No phone number above the fold on the contact page", where: "page 7" },
  { fact: "3 Google ads running since October", where: "ads library" },
  { fact: "Reviews say “hard to reach” 4 times", where: "Google reviews" },
  { fact: "Earlier note: wanted prices first", where: "GoHighLevel" },
];

export const TIMELINE = [
  { what: "Read 28 pages, reviews and ads", at: "9:12", done: true },
  { what: "Found the leak", at: "9:14", done: true },
  { what: "Wrote 3 questions", at: "9:15", done: true },
  { what: "Bot joins Zoom", at: "10:29", done: false },
];

export const CALL_STEPS = [
  { step: "Objective", ask: "What would make next year a great year for the business?" },
  { step: "Why it matters", ask: "What changes for you if you hit that number?" },
  { step: "Find the leak", ask: "When you are on a job and the phone rings, what happens to that call?" },
  {
    step: "Solution",
    ask: "If every missed call got a text back in a minute, how many more estimates would you book?",
  },
  {
    step: "Offer",
    ask: "Would it help if we set that up this week and you saw the first booked estimates by Friday?",
  },
];

export const BUSINESS_FACTS = [
  { label: "Industry", value: "Flooring contractor, residential" },
  { label: "Sells", value: "Hardwood, LVP, tile, refinishing" },
  { label: "Area", value: "Boise, Meridian, Nampa" },
  { label: "Reviews", value: "4.6 on Google, 38 reviews" },
  { label: "Signals", value: "Runs Google Ads; hiring an estimator" },
];

export const WEBSITE_RUNS = [
  { name: "WordPress", kind: "Website", found: true },
  { name: "Google Ads tag", kind: "Ads", found: true },
  { name: "Meta Pixel", kind: "Ads", found: true },
  { name: "Call tracking", kind: "Calls", found: true },
  { name: "Online booking", kind: "Scheduling", found: false },
  { name: "Chat or text widget", kind: "Lead capture", found: false },
];

export interface Service {
  name: string;
  does: string;
  setup: string;
  monthly: string;
  lever: "Conversion" | "Leads" | "Transactions";
  when: string;
  score: number;
  why: string;
}

export const SERVICES: Service[] = [
  {
    name: "Missed-call text-back",
    does: "Texts every missed caller in a minute",
    setup: "$1,500",
    monthly: "$297/mo",
    lever: "Conversion",
    when: "Voicemail or “we'll call back” on site",
    score: 9,
    why: "Leak proved on 2 pages",
  },
  {
    name: "AI receptionist",
    does: "Answers and books calls 24/7",
    setup: "$1,500",
    monthly: "$497/mo",
    lever: "Conversion",
    when: "Phone-heavy, no after-hours answer",
    score: 7,
    why: "No answer after hours",
  },
  {
    name: "Review engine",
    does: "Asks every customer for a review",
    setup: "$750",
    monthly: "$197/mo",
    lever: "Leads",
    when: "Under 50 Google reviews",
    score: 6,
    why: "4.6 stars, 38 reviews",
  },
  {
    name: "Lead reactivation",
    does: "Re-contacts old leads in the CRM",
    setup: "$2,500",
    monthly: "",
    lever: "Transactions",
    when: "1,000+ old contacts",
    score: 5,
    why: "Ask first",
  },
];

export interface PastCall {
  id: string;
  business: string;
  when: string;
  outcome: string;
  tone: "warn" | "good" | "plain" | "accent";
}

export const PAST_CALLS: PastCall[] = [
  { id: "bright", business: "Bright Smile Ortho", when: "Yesterday 9:00 AM", outcome: "Outcome needed", tone: "warn" },
  { id: "keystone", business: "Keystone Law", when: "Yesterday 2:00 PM", outcome: "Follow-up Dec 19", tone: "accent" },
  { id: "copper", business: "Copper Kettle Catering", when: "Dec 12", outcome: "Won · $3,000", tone: "good" },
  { id: "northside", business: "Northside Auto", when: "Dec 11", outcome: "Lost · not a fit", tone: "plain" },
];

export const TRANSCRIPT = [
  {
    at: "02:14",
    who: "Priya Shah",
    them: true,
    said: "Most new patients find us on Google, then they call. If the front desk is busy, it goes to voicemail.",
  },
  { at: "02:31", who: "You", them: false, said: "What happens to those voicemails?" },
  { at: "02:40", who: "Priya Shah", them: true, said: "Honestly, about half never get called back the same day." },
  {
    at: "05:12",
    who: "You",
    them: false,
    said: "If every after-hours call got answered and booked, how many more consults a month would that be?",
  },
  {
    at: "05:30",
    who: "Priya Shah",
    them: true,
    said: "Maybe eight to ten. Each one is worth around six thousand if they start treatment.",
  },
];

export const SUMMARY = [
  "About half of after-hours calls are not returned the same day.",
  "Priya estimates 8 to 10 more consults a month if every call were answered; each start is worth about $6,000.",
  "Agreed to an AI receptionist trial; wants pricing in writing.",
];

export interface AgendaItem {
  time: string;
  title: string;
  detail: string;
  bot: boolean;
  note?: string;
}

export const AGENDA: { day: string; items: AgendaItem[] }[] = [
  {
    day: "Today",
    items: [
      { time: "10:30 – 11:00", title: "Intro call · Ridge Flooring", detail: "Zoom · GoHighLevel booking · Report Ready", bot: true },
      { time: "12:00 – 12:30", title: "Team standup", detail: "Google Meet · internal only · Skipped: internal", bot: false },
      { time: "1:00 – 1:45", title: "Intro call · Harbor Dental Group", detail: "Google Meet · GoHighLevel booking · Report Ready", bot: true },
      { time: "3:30 – 4:00", title: "Discovery · Summit HVAC", detail: "Microsoft Teams · Calendly booking · Report Ready", bot: true },
    ],
  },
  {
    day: "Tomorrow",
    items: [
      { time: "9:00 – 9:30", title: "Follow-up · Copper Kettle Catering", detail: "Zoom · Google Calendar · Notes from Dec 12", bot: true },
      { time: "11:00 – 11:30", title: "Call with a new lead", detail: "No meeting link", bot: false, note: "Add a meeting link" },
      { time: "2:00 – 2:30", title: "Intro call · Pine & Co. Landscaping", detail: "Zoom · GoHighLevel booking · Reading website…", bot: true },
    ],
  },
];

export interface Playbook {
  id: string;
  name: string;
  does: string;
  fixes: string;
  category: string;
  matches: boolean;
  inside: string[];
}

export const LIBRARY_CATEGORIES = [
  "Missed calls and leads",
  "Reviews and reputation",
  "Booking and no-shows",
  "Follow-up and reactivation",
];

export const LIBRARY: Playbook[] = [
  {
    id: "text-back",
    name: "Missed-call text-back",
    does: "Texts every missed caller within a minute and books them.",
    fixes: "close rate",
    category: "Missed calls and leads",
    matches: true,
    inside: [
      "Signals the report checks: voicemail-only contact page, “we'll call you back”",
      "3 questions for the call",
      "Value: missed calls × close rate × average job",
    ],
  },
  {
    id: "receptionist",
    name: "AI receptionist",
    does: "Answers calls after hours and during jobs, books into your calendar.",
    fixes: "close rate",
    category: "Missed calls and leads",
    matches: true,
    inside: [
      "Signals the report checks: after-hours calls, phone on site, reviews saying “hard to reach”",
      "4 questions for the call",
      "Value: missed calls × close rate × average job",
      "3 answers to “we already have a receptionist”",
    ],
  },
  {
    id: "reviews",
    name: "Review engine",
    does: "Asks every finished job for a Google review, routes unhappy ones to you.",
    fixes: "leads",
    category: "Reviews and reputation",
    matches: true,
    inside: ["Signals the report checks: review count and rating", "3 questions for the call", "Value: extra leads from rating"],
  },
  {
    id: "speed",
    name: "Speed-to-lead",
    does: "Calls or texts new form leads in under 5 minutes.",
    fixes: "close rate",
    category: "Missed calls and leads",
    matches: false,
    inside: ["Signals the report checks: forms with no instant reply", "3 questions for the call"],
  },
  {
    id: "no-show",
    name: "No-show recovery",
    does: "Reminders before the visit and a rebook text after a no-show.",
    fixes: "jobs per customer",
    category: "Booking and no-shows",
    matches: false,
    inside: ["Signals the report checks: online booking", "2 questions for the call"],
  },
  {
    id: "reactivation",
    name: "Past-customer reactivation",
    does: "A 3-message campaign to customers who haven't booked in a year.",
    fixes: "jobs per customer",
    category: "Follow-up and reactivation",
    matches: false,
    inside: ["Signals the report checks: CRM size", "3 questions for the call"],
  },
];

export const LIVE_TRANSCRIPT = [
  { who: "You", said: "And when the office is closed?" },
  { who: "Dana", said: "It goes to voicemail. Honestly I'd say ", mark: "half of them", after: " never call back." },
  { who: "Dana", said: "We get maybe ", mark: "30 of those a month", after: ", more in spring." },
];

export const LIVE_OFFERS = [
  { name: "Missed-call text-back", lever: "Conversion", detail: "Texts every missed caller in a minute · $1,500 + $297/mo", value: "+$49,900/yr", fit: "Strong fit" },
  { name: "AI receptionist", lever: "Conversion", detail: "Answers and books after hours · $1,500 + $497/mo", value: "+$38,900/yr", fit: "Possible" },
  { name: "Review engine", lever: "Leads", detail: "Ask how many jobs end in a review first", value: "Not yet", fit: "Ask first" },
];
