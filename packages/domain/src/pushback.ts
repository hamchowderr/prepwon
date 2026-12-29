/**
 * What owners say instead of yes, and the one question that finds out what they
 * mean. The questions are fixed text: a model only says which kind it heard and
 * the owner's words. Browser-safe: no Node imports.
 */
import type { TeamAnswers } from './answers.ts'
import { wasSaid } from './capacity.ts'
import type { Line } from './call.ts'
import { WHO_ELSE } from './who-else.ts'

export const PUSHBACK_KINDS = ['think', 'price', 'decider', 'email', 'later', 'cheaper', 'trust', 'staff', 'rely', 'comparing', 'crm', 'breakdown'] as const
export type PushbackKind = (typeof PUSHBACK_KINDS)[number]

export interface PushbackInfo {
  name: string
  /** What counts as this kind, for the model that listens. */
  means: string
  /** What the rep asks back. */
  ask: string
  /** What the rep asks when the answer to that is vague. Only some kinds have one. */
  then?: string
  /** What the rep asks before it comes up, so it is settled before a price is named. */
  early: string
  /** How an owner in practice says it, and what is behind it. */
  says: string
  behind: string
}

export const PUSHBACKS: Record<PushbackKind, PushbackInfo> = {
  think: {
    name: 'Wants To Think About It',
    means: 'they want to think about it or get back to the rep',
    ask: 'Of course. What do you want to think over: the price, the timing, or whether it will work for you?',
    then: 'If you had to say right now, are you leaning toward yes or no, and what is behind that?',
    early: 'What would you need to know to feel sure, whichever way you decide?',
    says: 'Let me think about it.',
    behind: 'You are not sure your team would use it.',
  },
  price: {
    name: 'Worried About The Price',
    means: 'it costs too much, or they have no budget for it',
    ask: 'Fair enough. What would it need to bring in each month for that price to make sense?',
    early: 'If this stays the way it is for another year, what does that cost you?',
    says: 'That is a lot of money for us right now.',
    behind: 'You cannot see yet how it would pay for itself.',
  },
  decider: {
    name: 'Someone Else Decides',
    means: 'a partner, spouse, manager or someone else has to agree',
    ask: 'Makes sense. When could the three of us talk, so they can ask me anything directly?',
    early: WHO_ELSE.ask,
    says: 'I need to run this by my partner first.',
    behind: 'Your partner looks after the money and has not heard about this call.',
  },
  email: {
    name: 'Wants An Email',
    means: 'they ask for an email or a document to end the talk, not as part of an agreed next step',
    ask: 'Happy to. What should it cover so it helps you decide?',
    early: 'Shall we pick our next time to talk before we finish, so nothing waits on an email?',
    says: 'Just send me an email with the details.',
    behind: 'You want the price and what happens first in writing, and you would read it if it were short.',
  },
  later: {
    name: 'Not Right Now',
    means: 'the timing is wrong, they are too busy, or they want to wait',
    ask: 'That is fine. What would need to change for this to be the right time?',
    early: 'If we find something worth fixing, when would be a good week to start?',
    says: 'It is not a good time for us.',
    behind: 'You are in a busy stretch and worry that setting it up takes your own hours.',
  },
  cheaper: {
    name: 'Has A Cheaper Way',
    means: 'a cheaper tool would do it, their own person will do it, or they will do it themselves',
    ask: 'That could work. What has kept it from being set up so far?',
    early: 'What do you use for this today, and what does it still leave to you?',
    says: 'I have a guy who can probably set that up for me.',
    behind: 'Your guy has had it on his list for months and has not started.',
  },
  trust: {
    name: 'Does Not Trust AI',
    means: 'AI is impersonal, makes mistakes, or their customers would not like it',
    ask: 'I hear you. What does a customer get today when nobody is free to answer them?',
    early: 'Where do your customers need a person, and where is a quick automatic reply fine?',
    says: 'My customers want to talk to a person, not a robot.',
    behind: 'You once called a company with a phone robot and hung up on it.',
  },
  staff: {
    name: 'Worried About Their Team',
    means: 'it would replace their staff or upset them',
    ask: 'What would you want your team to do with the time it gives back?',
    early: 'Who on your team would use this every day, and what would make their day easier?',
    says: 'Is this going to replace my people?',
    behind: 'Your team has been with you for years, and you do not want them to hear it as a threat.',
  },
  rely: {
    name: 'Worried About Relying On You',
    means: 'who owns the data, whether they can cancel, or the rep being one person or a small company',
    ask: 'Good question. If we ever stopped working together, what would you want to keep in your hands?',
    early: 'When you worked with an outside company before, what went well and what did not?',
    says: 'What happens to all of this if you disappear?',
    behind: 'Someone who did your website stopped answering, and you lost access to it.',
  },
  comparing: {
    name: 'Comparing Companies',
    means: 'they are talking to other companies that would do this for them, or want more quotes first. A cheaper tool, their own person or doing it themselves is cheaper, not this',
    ask: 'That makes sense. Who have you looked at, and what did you like and not like?',
    early: 'Have you looked at anyone else for this? What did you like, and what did you not?',
    says: 'I am talking to two other companies about this.',
    behind: 'You have one other quote. It costs less, but it does not say what you would get for it.',
  },
  crm: {
    name: 'Says Their CRM Does It',
    means: 'the CRM or other software they already pay for does this. A new tool that costs less is cheaper, not this',
    ask: 'Good. Is that part switched on, and what happened to the last enquiry that came in after hours?',
    early: 'Which software do you use for enquiries today, and what does it do on its own?',
    says: 'Our CRM already does that.',
    behind: 'You were told it can do this when you bought it. Nobody has switched it on, and you are not sure how.',
  },
  breakdown: {
    name: 'Wants The Price Broken Down',
    means: 'after a price was said, they ask what each part costs or for the price line by line. This one counts even though it is a question',
    ask: 'Happy to. Before the parts, what result would make the whole price worth it to you?',
    early: 'When you look at a price, what do you need to see in it to feel sure?',
    says: 'Can you break that price down for me?',
    behind: 'A company you hired before added charges you did not expect, so you want to know what each part is for.',
  },
}

/** One pushback on a live call: the owner's words, and when they were said (seconds into the recording). `vague` when it answers the question back without saying what holds them back. */
export type Pushback = { kind: PushbackKind; quote: string; at: number; vague?: true }

/** What a model heard, before its words are checked. */
export type HeardPushback = Pick<Pushback, 'kind' | 'quote'>

/** How long the rep's screen keeps a pushback up, in seconds of the call. */
export const PUSHBACK_SECONDS = 90

/** Whether words said at `at` answer a question back that has a second one: the pushback before them is that kind and still on the screen, and the rep spoke in between. */
function answersFirst(all: Pushback[], at: number, lines: Line[]): boolean {
  const before = all.filter((p) => p.at < at).at(-1)
  return !!before && !!PUSHBACKS[before.kind].then && at - before.at <= PUSHBACK_SECONDS && lines.some((l) => l.rep && l.at > before.at && l.at <= at)
}

/**
 * The call's pushbacks with the new ones. One is kept only when the owner said
 * its words, and once however often it is reported. `vague` is the owner's
 * words that answered a question back without saying what holds them back; it
 * counts only as such an answer. Saying the same thing again is vague too,
 * unless another reason came with it.
 */
export function addPushbacks(have: Pushback[], heard: HeardPushback[], lines: Line[], vague?: string | null): Pushback[] {
  const theirs = lines.filter((l) => !l.rep)
  const out = [...have]
  // The newest line the words start in, because an owner may say the same thing twice.
  const saidAt = (quote: string) => {
    let from = theirs.length - 1
    while (from >= 0 && !wasSaid(quote, theirs.slice(from).map((l) => l.text))) from--
    return theirs[from]?.at ?? null
  }
  for (const { kind, quote } of heard) {
    const at = saidAt(quote)
    if (at === null || !PUSHBACK_KINDS.includes(kind)) continue
    if (!out.some((p) => p.kind === kind && p.at === at)) out.push({ kind, quote, at })
  }
  out.sort((a, b) => a.at - b.at)
  const at = vague ? saidAt(vague) : null
  // Any reason heard in the same line makes the answer a clear one.
  if (vague && at !== null && !out.some((p) => p.at === at) && answersFirst(out, at, lines)) {
    out.push({ kind: out.filter((p) => p.at < at).at(-1)!.kind, quote: vague, at })
    out.sort((a, b) => a.at - b.at)
  }
  return out.map((p) => {
    const again = out.filter((o) => o.at < p.at).at(-1)?.kind === p.kind && !out.some((o) => o.at === p.at && o.kind !== p.kind) && answersFirst(out, p.at, lines)
    return again ? { ...p, vague: true as const } : p
  })
}

/** The pushback to answer now, with the org's own answer when it saved one, else the question to ask back. After a vague answer to that, the second question. Null once the call has moved on. */
export function openPushback(pushbacks: Pushback[], now: number, answers: TeamAnswers = {}) {
  const last = pushbacks.at(-1)
  if (!last || now - last.at > PUSHBACK_SECONDS) return null
  const { name, ask, then } = PUSHBACKS[last.kind]
  if (last.vague && then) return { ...last, name, ask: then, team: false }
  const team = answers[last.kind]
  return { ...last, name, ask: team ?? ask, team: !!team }
}

/** Where a reader of a finished call found one: the owner's line, and the rep's reply when there was one. */
export type FoundPushback = { kind: PushbackKind; owner: number; rep: number | null }

/** One pushback in a review. `line` is where the owner said it; `rep` is null when the rep did not reply to it. */
export type ReviewedPushback = { kind: PushbackKind; line: number; owner: string; rep: string | null }

/** The words of each pushback found, in the order they were said. One that does not point at an owner's line is dropped, and a reply counts only when it is the rep's and comes after. */
export function reviewedPushbacks(lines: Line[], found: FoundPushback[]): ReviewedPushback[] {
  const seen = new Set<number>()
  return [...found]
    .sort((a, b) => a.owner - b.owner)
    .flatMap(({ kind, owner, rep }) => {
      const said = lines[owner]
      if (!said || said.rep || seen.has(owner)) return []
      seen.add(owner)
      const reply = rep !== null && rep > owner ? lines[rep] : undefined
      return [{ kind, line: owner, owner: said.text, rep: reply?.rep ? reply.text : null }]
    })
}
