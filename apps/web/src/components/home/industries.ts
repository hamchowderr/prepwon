/**
 * Sample businesses for the home page's industry picker. Every business, person
 * and number here is a sample and is captioned as one on the page.
 */

export type IndustryId = "dental" | "hvac" | "law" | "spa";

export type Lever = "leads" | "conversion" | "transactions" | "average sale" | "margin";

export type Industry = {
  id: IndustryId;
  /** Picker label. */
  label: string;
  person: string;
  firstName: string;
  company: string;
  /** A reserved .example domain. */
  domain: string;
  platform: string;
  /** Hero: the live call card. */
  call: {
    /** `mark` is the part of `text` the co-pilot highlights. */
    lines: { who: string; text: string; mark?: string }[];
    /** The five profit numbers in order; `weak` marks the weakest. */
    metrics: { label: string; value: string; weak: boolean }[];
    askFirst: string;
    askNext: string;
    offer: string;
    offerValue: string;
  };
  /** The seven story steps, Monday booking to signed. */
  story: { time: string; title: string; body: string }[];
  booking: { day: string; slots: [string, string, string] };
  briefReady: { time: string; when: string; leak: string; askFirst: string };
  /** Step 3: three numbers on the rep's screen; the second is the weakest. */
  live: { metrics: { label: string; value: string }[]; ask: string };
  gap: { math: string; meaning: string };
  crmNote: { time: string; goal: string; weakest: string; bestOffer: string; nextStep: string };
  followUp: { ready: string; subject: string; body: string; offer: string; price: string };
  won: { dealValue: string; closedBy: string[] };
  brief: {
    page: string;
    quote: string;
    header: string;
    known: { fact: string; source: string }[];
    leak: string;
    leakSource: string;
    /** A review that backs up the reviews finding. */
    review: string;
    /** The price line on their prices page. */
    priceRow: { item: string; price: string };
    ask: string[];
    /** `why` says how the service was matched to what the research found. */
    fits: { name: string; score: number; why: string }[];
  };
  /** Caption under each of the five formula numbers. */
  formulaNotes: string[];
  /** Problems this industry usually has; `found` marks the one the research points to, with why. */
  /** What usually goes wrong in this industry, and the kind of fix that usually suits it. */
  patterns: { problem: string; found?: string; fix: { kind: FixKind; what: string } }[];
  playbooks: { lever: Lever; questions: number; name: string; audience: string; price?: string }[];
};

/** Fixed Steps: the same input always gets the same output. AI Step: the work needs judgment. */
export type FixKind = "Fixed Steps" | "AI Step";

export const INDUSTRIES: Industry[] = [
  {
    id: "dental",
    label: "Dental Practice",
    person: "Dana Reyes",
    firstName: "Dana",
    company: "Brightside Dental",
    domain: "brightsidedental.example",
    platform: "Zoom",
    call: {
      lines: [
        {
          who: "You",
          text: "How do new patients usually reach you?",
        },
        {
          who: "Dana",
          text: "Mostly calls. Maybe sixty a month.",
        },
        {
          who: "Dana",
          text: "Honestly, a lot go to voicemail. Maybe 40 percent.",
          mark: "Maybe 40 percent.",
        },
        {
          who: "You",
          text: "Of the calls you miss, how many become booked visits?",
        },
      ],
      metrics: [
        {
          label: "Leads",
          value: "60",
          weak: false,
        },
        {
          label: "Conversion",
          value: "35%",
          weak: true,
        },
        {
          label: "Avg Visit",
          value: "$210",
          weak: false,
        },
        {
          label: "Visits / Yr",
          value: "2.4",
          weak: false,
        },
        {
          label: "Margin",
          value: "38%",
          weak: false,
        },
      ],
      askFirst: "Walk me through what happens when a new patient calls.",
      askNext: "Of the calls you miss, how many become booked visits?",
      offer: "Missed-Call Text Back",
      offerValue: "+$4,200 / mo",
    },
    story: [
      {
        time: "Mon 09:02",
        title: "A Prospect Books a Call.",
        body: "Dana Reyes, owner of Brightside Dental, books Thursday at 10:30 on your calendar. prepwon sees the booking and starts researching the business. You set up nothing per call.",
      },
      {
        time: "Mon 09:09",
        title: "You Walk in Knowing the Business.",
        body: "prepwon reads the website, Google reviews and listings: phone-only booking, a $129 new-patient exam, reviews that mention waiting for a call back. Set against what usually goes wrong for dental practices, that points to a likely problem to confirm. Anything it couldn't find, like how many calls come in, becomes a question for the call.",
      },
      {
        time: "Thu 10:30",
        title: "The Call Gets the Numbers.",
        body: "The notetaker joins the Zoom call. As Dana talks, leads, conversion, avg visit, visits / yr and margin fill in. Conversion lights up as the weakest, and your next question changes to dig into it.",
      },
      {
        time: "Thu 10:44",
        title: "Dana Sees the Gap.",
        body: "Turn on the camera view and Dana sees their own numbers multiplied out. It is the problem in Dana's own words, not a pitch. Your offers and prices never leave your screen.",
      },
      {
        time: "Thu 11:04",
        title: "Your CRM Has the Whole Call.",
        body: "Dana's contact in your CRM gets the goal, the numbers given, the offer you discussed and the next step you agreed. Your team gets a summary in Slack. Nobody types up notes.",
      },
      {
        time: "Thu 11:20",
        title: "The Follow-Up Is Already Written.",
        body: "A recap email in plain words with Dana's own numbers, and a proposal for missed-call text back priced from your playbook. You read it, change what you like and send it while the call is still fresh.",
      },
      {
        time: "Tue 15:40",
        title: "Dana Signs.",
        body: "The deal moves to Won in your CRM. prepwon records the question, the numbers and the offer that closed it, so your next pre-call report for a business like this starts sharper.",
      },
    ],
    booking: {
      day: "Thursday",
      slots: ["10:00", "10:30", "11:00"],
    },
    briefReady: {
      time: "09:09",
      when: "Thursday 10:30",
      leak: "Likely problem: missed new-patient calls (phone-only booking, 9 reviews mention waiting).",
      askFirst: "Not found, ask first: how many calls a month go to voicemail?",
    },
    live: {
      metrics: [
        {
          label: "Leads",
          value: "60",
        },
        {
          label: "Conversion",
          value: "35%",
        },
        {
          label: "Visits / Yr",
          value: "2.4",
        },
      ],
      ask: "Of the calls you miss, how many become booked visits?",
    },
    gap: {
      math: "60 calls × 40% missed = 24 patients",
      meaning: "a month who never book",
    },
    crmNote: {
      time: "11:04",
      goal: "40 new patients a month by summer",
      weakest: "Conversion, 35%",
      bestOffer: "Missed-call text back, +$4,200 / mo",
      nextStep: "Proposal by email today",
    },
    followUp: {
      ready: "11:20",
      subject: "The 24 patients a month we talked about",
      body: "Dana, you said about 60 new-patient calls come in a month and 4 in 10 reach voicemail. That is roughly 24 people a month who never book. Here is how a text back within a minute catches them.",
      offer: "Missed-Call Text Back",
      price: "$1,200 / mo",
    },
    won: {
      dealValue: "$14,400 / yr",
      closedBy: [
        'Question: "Of the calls you miss, how many become booked visits?"',
        "Own math on screen: 60 calls × 40% missed = 24 patients",
        "Offer: Missed-call text back, sent the same day",
      ],
    },
    brief: {
      page: "Contact Us",
      quote: "Leave a message and our front desk will return your call within two business days.",
      header: "THU 10:30 · DANA REYES, OWNER",
      known: [
        {
          fact: "Books new patients by phone only. No online booking.",
          source: "website",
        },
        {
          fact: "New-patient exam listed at $129.",
          source: "/pricing",
        },
        {
          fact: "4.6 stars from 212 reviews. 9 mention waiting for a call back.",
          source: "Google reviews",
        },
        {
          fact: "Practices like this most often lose new patients on missed calls.",
          source: "dental playbook",
        },
      ],
      leak: "New-patient calls go to voicemail and wait up to two days for a reply.",
      leakSource: "/contact",
      review: "Great cleaning, but I called twice and waited three days for anyone to call me back.",
      priceRow: { item: "New-Patient Exam", price: "$129" },
      ask: [
        "How many new-patient calls come in a month?",
        "How many of those reach voicemail?",
        "What is a new patient worth in year one?",
      ],
      fits: [
        {
          name: "Missed-Call Text Back",
          score: 92,
          why: "Answers the likely problem: calls going to voicemail",
        },
        {
          name: "Online Booking",
          score: 81,
          why: "No online booking on their site",
        },
        {
          name: "Review Requests",
          score: 64,
          why: "Strong rating already, so it ranks lower",
        },
      ],
    },
    patterns: [
      { problem: "Missed New-Patient Calls", found: "Phone-only booking; 9 reviews mention waiting for a call back", fix: { kind: "Fixed Steps", what: "Missed-call text back with a booking link" } },
      { problem: "Patients Overdue for a Recall Visit", fix: { kind: "Fixed Steps", what: "Recall reminders by text and email" } },
      { problem: "Treatment Plans That Never Get Booked", fix: { kind: "AI Step", what: "Follow-ups that answer each patient's questions" } },
    ],
    formulaNotes: ["People who ask", "Weakest here", "Spent each time", "Times each buys", "Kept as profit"],
    playbooks: [
      {
        lever: "conversion",
        questions: 5,
        name: "Missed-Call Text Back",
        audience: "For owners who miss calls",
        price: "$1,200 / mo",
      },
      {
        lever: "conversion",
        questions: 4,
        name: "Online Booking",
        audience: "For practices that book by phone",
      },
      {
        lever: "leads",
        questions: 4,
        name: "Review Requests",
        audience: "For local practices",
      },
      {
        lever: "conversion",
        questions: 6,
        name: "Lead Follow-Up Sequence",
        audience: "For anyone with a contact form",
      },
      {
        lever: "transactions",
        questions: 4,
        name: "Recall Reminders",
        audience: "For patients due a cleaning",
      },
      {
        lever: "average sale",
        questions: 5,
        name: "Treatment Plan Follow-Up",
        audience: "For unscheduled treatment",
      },
    ],
  },
  {
    id: "hvac",
    label: "HVAC Company",
    person: "Marcus Bell",
    firstName: "Marcus",
    company: "Bell Heating & Air",
    domain: "bellheatingair.example",
    platform: "Google Meet",
    call: {
      lines: [
        {
          who: "You",
          text: "What happens after a tune-up visit?",
        },
        {
          who: "Marcus",
          text: "Tech fixes it, we send the invoice. Done.",
        },
        {
          who: "Marcus",
          text: "We have a plan, but maybe 1 in 20 signs up.",
          mark: "maybe 1 in 20 signs up.",
        },
        {
          who: "You",
          text: "How many of last year's customers called you again this year?",
        },
      ],
      metrics: [
        {
          label: "Leads",
          value: "140",
          weak: false,
        },
        {
          label: "Conversion",
          value: "52%",
          weak: false,
        },
        {
          label: "Avg Job",
          value: "$380",
          weak: false,
        },
        {
          label: "Jobs / Yr",
          value: "1.1",
          weak: true,
        },
        {
          label: "Margin",
          value: "31%",
          weak: false,
        },
      ],
      askFirst: "What do your techs say about the plan at the door?",
      askNext: "How many of last year's customers called you again this year?",
      offer: "Maintenance Plan Program",
      offerValue: "+$6,800 / mo",
    },
    story: [
      {
        time: "Mon 08:40",
        title: "A Prospect Books a Call.",
        body: "Marcus Bell, owner of Bell Heating & Air, books Tuesday at 14:00 on your calendar. prepwon sees the booking and starts researching the business. You set up nothing per call.",
      },
      {
        time: "Mon 08:47",
        title: "You Walk in Knowing the Business.",
        body: "prepwon reads the website, Google reviews and listings: 24/7 repairs, an $89 tune-up, no plan price anywhere, 530 reviews that are almost all one-time repairs. Set against what usually goes wrong for HVAC companies, that points to a likely problem to confirm. Anything it couldn't find, like how many customers are on a plan, becomes a question for the call.",
      },
      {
        time: "Tue 14:00",
        title: "The Call Gets the Numbers.",
        body: "The notetaker joins the Google Meet call. As Marcus talks, leads, conversion, avg job, jobs / yr and margin fill in. Jobs / yr lights up as the weakest, and your next question changes to dig into it.",
      },
      {
        time: "Tue 14:12",
        title: "Marcus Sees the Gap.",
        body: "Turn on the camera view and Marcus sees their own numbers multiplied out. It is the problem in Marcus's own words, not a pitch. Your offers and prices never leave your screen.",
      },
      {
        time: "Tue 14:31",
        title: "Your CRM Has the Whole Call.",
        body: "Marcus's contact in your CRM gets the goal, the numbers given, the offer you discussed and the next step you agreed. Your team gets a summary in Slack. Nobody types up notes.",
      },
      {
        time: "Tue 14:45",
        title: "The Follow-Up Is Already Written.",
        body: "A recap email in plain words with Marcus's own numbers, and a proposal for maintenance plan program priced from your playbook. You read it, change what you like and send it while the call is still fresh.",
      },
      {
        time: "Fri 11:15",
        title: "Marcus Signs.",
        body: "The deal moves to Won in your CRM. prepwon records the question, the numbers and the offer that closed it, so your next pre-call report for a business like this starts sharper.",
      },
    ],
    booking: {
      day: "Tuesday",
      slots: ["13:30", "14:00", "14:30"],
    },
    briefReady: {
      time: "08:47",
      when: "Tuesday 14:00",
      leak: "Likely problem: one-time customers (no plan page, reviews are single repairs).",
      askFirst: "Not found, ask first: how many customers are on a plan?",
    },
    live: {
      metrics: [
        {
          label: "Leads",
          value: "140",
        },
        {
          label: "Jobs / Yr",
          value: "1.1",
        },
        {
          label: "Avg Job",
          value: "$380",
        },
      ],
      ask: "How many of last year's customers called you again this year?",
    },
    gap: {
      math: "1,400 customers × 5% on a plan = 70",
      meaning: "members out of 1,400",
    },
    crmNote: {
      time: "14:31",
      goal: "Steady work through spring and fall",
      weakest: "Jobs / yr, 1.1",
      bestOffer: "Maintenance plan program, +$6,800 / mo",
      nextStep: "Proposal by email today",
    },
    followUp: {
      ready: "14:45",
      subject: "Turning 1,400 repair customers into plan members",
      body: "Marcus, you said about 1,400 customers called you last year and maybe 1 in 20 is on your plan. Most only call when something breaks. Here is how offering the plan at every visit fills your slow months.",
      offer: "Maintenance Plan Program",
      price: "$900 / mo",
    },
    won: {
      dealValue: "$10,800 / yr",
      closedBy: [
        'Question: "How many of last year\'s customers called you again this year?"',
        "Own math on screen: 1,400 customers × 5% on a plan = 70",
        "Offer: Maintenance plan program, sent the same day",
      ],
    },
    brief: {
      page: "Services",
      quote: "Comfort Club: ask your technician for details.",
      header: "TUE 14:00 · MARCUS BELL, OWNER",
      known: [
        {
          fact: "24/7 repair and installs. No plan page or plan price.",
          source: "website",
        },
        {
          fact: "Furnace tune-up listed at $89.",
          source: "/services",
        },
        {
          fact: "4.8 stars from 530 reviews. Almost all are one-time repairs.",
          source: "Google reviews",
        },
        {
          fact: "Shops like this grow by turning one-time repairs into plan members.",
          source: "HVAC playbook",
        },
      ],
      leak: "Customers buy once and don't come back until something breaks.",
      leakSource: "/services",
      review: "Fixed our AC the same day. Great tech, we'll call them next time something breaks.",
      priceRow: { item: "Furnace Tune-Up", price: "$89" },
      ask: [
        "How many customers are on a plan today?",
        "How many repair customers book again within a year?",
        "What does a plan member spend in a year?",
      ],
      fits: [
        {
          name: "Maintenance Plan Program",
          score: 90,
          why: "Answers the likely problem: one-time customers",
        },
        {
          name: "Seasonal Tune-Up Reminders",
          score: 78,
          why: "They already sell an $89 tune-up; reminders bring customers back",
        },
        {
          name: "Review Requests",
          score: 55,
          why: "530 reviews already, so it ranks lower",
        },
      ],
    },
    patterns: [
      { problem: "One-Time Customers with No Plan", found: "No plan page or price; reviews are single repairs", fix: { kind: "Fixed Steps", what: "Maintenance plan offer after each repair" } },
      { problem: "Quiet Months Between Seasons", fix: { kind: "Fixed Steps", what: "Tune-up campaign to past customers" } },
      { problem: "Big Install Quotes Lost on Price", fix: { kind: "AI Step", what: "Quote follow-ups that answer each objection" } },
    ],
    formulaNotes: ["People who ask", "Share who buy", "Spent each time", "Weakest here", "Kept as profit"],
    playbooks: [
      {
        lever: "transactions",
        questions: 6,
        name: "Maintenance Plan Program",
        audience: "For shops with one-time repair customers",
        price: "$900 / mo",
      },
      {
        lever: "transactions",
        questions: 4,
        name: "Seasonal Tune-Up Reminders",
        audience: "For past customers before each season",
      },
      {
        lever: "conversion",
        questions: 5,
        name: "Missed-Call Text Back",
        audience: "For owners who miss calls",
      },
      {
        lever: "leads",
        questions: 4,
        name: "Review Requests",
        audience: "For local service companies",
      },
      {
        lever: "average sale",
        questions: 5,
        name: "Financing at the Quote",
        audience: "For replacement jobs",
      },
      {
        lever: "margin",
        questions: 5,
        name: "Price and Package Review",
        audience: "For owners who haven't raised prices",
      },
    ],
  },
  {
    id: "law",
    label: "Law Firm",
    person: "Priya Shah",
    firstName: "Priya",
    company: "Shah Family Law",
    domain: "shahfamilylaw.example",
    platform: "Microsoft Teams",
    call: {
      lines: [
        {
          who: "You",
          text: "What happens when someone fills out your contact form?",
        },
        {
          who: "Priya",
          text: "We get back to them in a day or two.",
        },
        {
          who: "Priya",
          text: "By then a lot have hired someone. Maybe half.",
          mark: "Maybe half.",
        },
        {
          who: "You",
          text: "How many form inquiries came in last month?",
        },
      ],
      metrics: [
        {
          label: "Leads",
          value: "45",
          weak: false,
        },
        {
          label: "Conversion",
          value: "22%",
          weak: true,
        },
        {
          label: "Avg Case",
          value: "$4,800",
          weak: false,
        },
        {
          label: "Referrals",
          value: "0.3",
          weak: false,
        },
        {
          label: "Margin",
          value: "44%",
          weak: false,
        },
      ],
      askFirst: "Who answers inquiries that come in after hours?",
      askNext: "How many form inquiries came in last month?",
      offer: "Same-Day Intake Follow-Up",
      offerValue: "+$9,600 / mo",
    },
    story: [
      {
        time: "Tue 16:20",
        title: "A Prospect Books a Call.",
        body: "Priya Shah, partner of Shah Family Law, books Wednesday at 11:00 on your calendar. prepwon sees the booking and starts researching the business. You set up nothing per call.",
      },
      {
        time: "Tue 16:27",
        title: "You Walk in Knowing the Business.",
        body: "prepwon reads the website, Google reviews and listings: consultations by form only, a $2,500 flat fee for an uncontested divorce, reviews that mention a slow first reply. Set against what usually goes wrong for law firms, that points to a likely problem to confirm. Anything it couldn't find, like how many inquiries come in, becomes a question for the call.",
      },
      {
        time: "Wed 11:00",
        title: "The Call Gets the Numbers.",
        body: "The notetaker joins the Microsoft Teams call. As Priya talks, leads, conversion, avg case, referrals and margin fill in. Conversion lights up as the weakest, and your next question changes to dig into it.",
      },
      {
        time: "Wed 11:16",
        title: "Priya Sees the Gap.",
        body: "Turn on the camera view and Priya sees their own numbers multiplied out. It is the problem in Priya's own words, not a pitch. Your offers and prices never leave your screen.",
      },
      {
        time: "Wed 11:35",
        title: "Your CRM Has the Whole Call.",
        body: "Priya's contact in your CRM gets the goal, the numbers given, the offer you discussed and the next step you agreed. Your team gets a summary in Slack. Nobody types up notes.",
      },
      {
        time: "Wed 11:50",
        title: "The Follow-Up Is Already Written.",
        body: "A recap email in plain words with Priya's own numbers, and a proposal for same-day intake follow-up priced from your playbook. You read it, change what you like and send it while the call is still fresh.",
      },
      {
        time: "Mon 10:05",
        title: "Priya Signs.",
        body: "The deal moves to Won in your CRM. prepwon records the question, the numbers and the offer that closed it, so your next pre-call report for a business like this starts sharper.",
      },
    ],
    booking: {
      day: "Wednesday",
      slots: ["10:30", "11:00", "11:30"],
    },
    briefReady: {
      time: "16:27",
      when: "Wednesday 11:00",
      leak: "Likely problem: slow first reply to inquiries (form only, reviews mention waiting).",
      askFirst: "Not found, ask first: how many inquiries come in a month?",
    },
    live: {
      metrics: [
        {
          label: "Leads",
          value: "45",
        },
        {
          label: "Conversion",
          value: "22%",
        },
        {
          label: "Referrals",
          value: "0.3",
        },
      ],
      ask: "How many form inquiries came in last month?",
    },
    gap: {
      math: "45 inquiries × 50% lost = 22 cases",
      meaning: "a month that hire someone else",
    },
    crmNote: {
      time: "11:35",
      goal: "Two more signed cases a month",
      weakest: "Conversion, 22%",
      bestOffer: "Same-day intake follow-up, +$9,600 / mo",
      nextStep: "Proposal by email today",
    },
    followUp: {
      ready: "11:50",
      subject: "The 22 inquiries a month that hire someone else",
      body: "Priya, you said about 45 inquiries come in a month and maybe half have hired someone by the time you reply. That is roughly 22 possible cases a month. Here is how a same-day reply keeps them with you.",
      offer: "Same-Day Intake Follow-Up",
      price: "$1,500 / mo",
    },
    won: {
      dealValue: "$18,000 / yr",
      closedBy: [
        'Question: "How many form inquiries came in last month?"',
        "Own math on screen: 45 inquiries × 50% lost = 22 cases",
        "Offer: Same-day intake follow-up, sent the same day",
      ],
    },
    brief: {
      page: "Free Consultation",
      quote: "Submit the form and an attorney will contact you within 1–2 business days.",
      header: "WED 11:00 · PRIYA SHAH, PARTNER",
      known: [
        {
          fact: "Free consultation by form only. No online scheduling.",
          source: "website",
        },
        {
          fact: "Uncontested divorce listed at a $2,500 flat fee.",
          source: "/fees",
        },
        {
          fact: "4.9 stars from 88 reviews. Several mention a slow first reply.",
          source: "Google reviews",
        },
        {
          fact: "Firms like this lose most new cases in the first day after an inquiry.",
          source: "law firm playbook",
        },
      ],
      leak: "New inquiries wait one to two business days for a first reply.",
      leakSource: "/consultation",
      review: "Very helpful once we talked, but it took two days to hear back after I filled out the form.",
      priceRow: { item: "Uncontested Divorce", price: "$2,500 Flat Fee" },
      ask: [
        "How many inquiries come in a month?",
        "How many become paid cases?",
        "What is an average case worth?",
      ],
      fits: [
        {
          name: "Same-Day Intake Follow-Up",
          score: 91,
          why: "Answers the likely problem: a slow first reply",
        },
        {
          name: "Online Consult Booking",
          score: 84,
          why: "Consultations are form-only today",
        },
        {
          name: "Review Requests",
          score: 47,
          why: "4.9 stars already, so it ranks lower",
        },
      ],
    },
    patterns: [
      { problem: "Slow First Reply to New Inquiries", found: "Contact form only; reviews mention waiting", fix: { kind: "AI Step", what: "Intake that reads each inquiry and routes it" } },
      { problem: "Consults That Never Sign", fix: { kind: "Fixed Steps", what: "Follow-up sequence after every consult" } },
      { problem: "Few Referrals from Past Clients", fix: { kind: "Fixed Steps", what: "Referral ask when a matter closes" } },
    ],
    formulaNotes: ["People who ask", "Weakest here", "Spent each time", "Times each buys", "Kept as profit"],
    playbooks: [
      {
        lever: "conversion",
        questions: 5,
        name: "Same-Day Intake Follow-Up",
        audience: "For firms that reply by email",
        price: "$1,500 / mo",
      },
      {
        lever: "conversion",
        questions: 4,
        name: "Online Consult Booking",
        audience: "For firms with a form only",
      },
      {
        lever: "leads",
        questions: 4,
        name: "Review Requests",
        audience: "For local firms",
      },
      {
        lever: "leads",
        questions: 6,
        name: "Referral Partner Program",
        audience: "For firms that rely on word of mouth",
      },
      {
        lever: "average sale",
        questions: 5,
        name: "Flat-Fee Packages",
        audience: "For firms that bill by the hour",
      },
      {
        lever: "transactions",
        questions: 4,
        name: "Past-Client Check-Ins",
        audience: "For clients with follow-on needs",
      },
    ],
  },
  {
    id: "spa",
    label: "Med Spa",
    person: "Jordan Lee",
    firstName: "Jordan",
    company: "Glow Aesthetics",
    domain: "glowaesthetics.example",
    platform: "Zoom",
    call: {
      lines: [
        {
          who: "You",
          text: "How often does a Botox client come back?",
        },
        {
          who: "Jordan",
          text: "Every three or four months, if they remember.",
        },
        {
          who: "Jordan",
          text: "We don't remind them. Some just drift off.",
          mark: "Some just drift off.",
        },
        {
          who: "You",
          text: "Of last spring's clients, how many came back this fall?",
        },
      ],
      metrics: [
        {
          label: "Leads",
          value: "90",
          weak: false,
        },
        {
          label: "Conversion",
          value: "48%",
          weak: false,
        },
        {
          label: "Avg Visit",
          value: "$420",
          weak: false,
        },
        {
          label: "Visits / Yr",
          value: "1.6",
          weak: true,
        },
        {
          label: "Margin",
          value: "52%",
          weak: false,
        },
      ],
      askFirst: "What happens after a client's first treatment?",
      askNext: "Of last spring's clients, how many came back this fall?",
      offer: "Rebooking Reminders",
      offerValue: "+$7,300 / mo",
    },
    story: [
      {
        time: "Wed 13:10",
        title: "A Prospect Books a Call.",
        body: "Jordan Lee, owner of Glow Aesthetics, books Friday at 09:30 on your calendar. prepwon sees the booking and starts researching the business. You set up nothing per call.",
      },
      {
        time: "Wed 13:17",
        title: "You Walk in Knowing the Business.",
        body: "prepwon reads the website, Google reviews and listings: booking by phone or Instagram DM, Botox at $13 a unit, no membership, few reviews that mention coming back. Set against what usually goes wrong for med spas, that points to a likely problem to confirm. Anything it couldn't find, like how many clients are active, becomes a question for the call.",
      },
      {
        time: "Fri 09:30",
        title: "The Call Gets the Numbers.",
        body: "The notetaker joins the Zoom call. As Jordan talks, leads, conversion, avg visit, visits / yr and margin fill in. Visits / yr lights up as the weakest, and your next question changes to dig into it.",
      },
      {
        time: "Fri 09:42",
        title: "Jordan Sees the Gap.",
        body: "Turn on the camera view and Jordan sees their own numbers multiplied out. It is the problem in Jordan's own words, not a pitch. Your offers and prices never leave your screen.",
      },
      {
        time: "Fri 10:01",
        title: "Your CRM Has the Whole Call.",
        body: "Jordan's contact in your CRM gets the goal, the numbers given, the offer you discussed and the next step you agreed. Your team gets a summary in Slack. Nobody types up notes.",
      },
      {
        time: "Fri 10:15",
        title: "The Follow-Up Is Already Written.",
        body: "A recap email in plain words with Jordan's own numbers, and a proposal for rebooking reminders priced from your playbook. You read it, change what you like and send it while the call is still fresh.",
      },
      {
        time: "Thu 17:20",
        title: "Jordan Signs.",
        body: "The deal moves to Won in your CRM. prepwon records the question, the numbers and the offer that closed it, so your next pre-call report for a business like this starts sharper.",
      },
    ],
    booking: {
      day: "Friday",
      slots: ["09:00", "09:30", "10:00"],
    },
    briefReady: {
      time: "13:17",
      when: "Friday 09:30",
      leak: "Likely problem: clients who don't rebook (no online calendar, no reminders).",
      askFirst: "Not found, ask first: how many clients are active?",
    },
    live: {
      metrics: [
        {
          label: "Leads",
          value: "90",
        },
        {
          label: "Visits / Yr",
          value: "1.6",
        },
        {
          label: "Avg Visit",
          value: "$420",
        },
      ],
      ask: "Of last spring's clients, how many came back this fall?",
    },
    gap: {
      math: "600 clients × 1.4 missed visits = 840",
      meaning: "visits a year nobody booked",
    },
    crmNote: {
      time: "10:01",
      goal: "Full weekday schedule",
      weakest: "Visits / yr, 1.6",
      bestOffer: "Rebooking reminders, +$7,300 / mo",
      nextStep: "Proposal by email today",
    },
    followUp: {
      ready: "10:15",
      subject: "The 840 visits a year your clients forget to book",
      body: "Jordan, you said about 600 active clients come in 1.6 times a year, when a treatment lasts three to four months. That is roughly 840 visits a year nobody booked. Here is how a reminder in the right week brings them back.",
      offer: "Rebooking Reminders",
      price: "$700 / mo",
    },
    won: {
      dealValue: "$8,400 / yr",
      closedBy: [
        'Question: "Of last spring\'s clients, how many came back this fall?"',
        "Own math on screen: 600 clients × 1.4 missed visits = 840",
        "Offer: Rebooking reminders, sent the same day",
      ],
    },
    brief: {
      page: "Book",
      quote: "Call us or send a DM on Instagram to book your next appointment.",
      header: "FRI 09:30 · JORDAN LEE, OWNER",
      known: [
        {
          fact: "Booking by phone or Instagram DM. No online calendar.",
          source: "website",
        },
        {
          fact: "Botox listed at $13 a unit. No membership offered.",
          source: "/pricing",
        },
        {
          fact: "4.7 stars from 310 reviews. Few mention coming back.",
          source: "Google reviews",
        },
        {
          fact: "Med spas earn most from clients who return every 3 to 4 months.",
          source: "med spa playbook",
        },
      ],
      leak: "Clients have to remember to rebook, and many don't.",
      leakSource: "/book",
      review: "Love my results! Just wish it was easier to book my next visit.",
      priceRow: { item: "Botox", price: "$13 / Unit" },
      ask: [
        "How many active clients do you have?",
        "How many came back in the last 4 months?",
        "What does a returning client spend in a year?",
      ],
      fits: [
        {
          name: "Rebooking Reminders",
          score: 89,
          why: "Answers the likely problem: clients don't rebook",
        },
        {
          name: "Membership Program",
          score: 80,
          why: "No membership offered today",
        },
        {
          name: "Online Booking",
          score: 72,
          why: "Booking is by phone or Instagram DM only",
        },
      ],
    },
    patterns: [
      { problem: "Clients Who Don't Rebook", found: "No online calendar and no reminders", fix: { kind: "Fixed Steps", what: "Online booking with rebook reminders" } },
      { problem: "One-Off Visits with No Membership", fix: { kind: "Fixed Steps", what: "Membership offer after the second visit" } },
      { problem: "Treatments Sold One at a Time", fix: { kind: "AI Step", what: "Treatment ideas from each client's history" } },
    ],
    formulaNotes: ["People who ask", "Share who buy", "Spent each time", "Weakest here", "Kept as profit"],
    playbooks: [
      {
        lever: "transactions",
        questions: 4,
        name: "Rebooking Reminders",
        audience: "For clients due their next treatment",
        price: "$700 / mo",
      },
      {
        lever: "transactions",
        questions: 6,
        name: "Membership Program",
        audience: "For regular clients",
      },
      {
        lever: "conversion",
        questions: 4,
        name: "Online Booking",
        audience: "For spas that book by phone or dm",
      },
      {
        lever: "leads",
        questions: 4,
        name: "Review Requests",
        audience: "For local spas",
      },
      {
        lever: "average sale",
        questions: 5,
        name: "Treatment Bundles",
        audience: "For first-time clients",
      },
      {
        lever: "conversion",
        questions: 5,
        name: "Lead Follow-Up Sequence",
        audience: "For instagram inquiries",
      },
    ],
  },
];

export const DEFAULT_INDUSTRY: IndustryId = "dental";

/** Playbooks for one industry that fix `lever`, or all of them. */
export function filterPlaybooks(playbooks: Industry["playbooks"], lever?: Lever): Industry["playbooks"] {
  return lever ? playbooks.filter((p) => p.lever === lever) : playbooks;
}
