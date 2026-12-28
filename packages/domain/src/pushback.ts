/**
 * What owners say instead of yes, and the one question that finds out what they
 * mean. The questions are fixed text: a model only says which kind it heard and
 * the owner's words. Browser-safe: no Node imports.
 */
import type { TeamAnswers } from './answers.ts'
import { wasSaid } from './capacity.ts'
import type { Line } from './call.ts'
import { WHO_ELSE } from './who-else.ts'

export const PUSHBACK_KINDS = ['think', 'price', 'decider', 'email', 'later', 'cheaper', 'trust', 'staff', 'rely'] as const
export type PushbackKind = (typeof PUSHBACK_KINDS)[number]

export interface PushbackInfo {
  name: string
  /** What counts as this kind, for the model that listens. */
  means: string
  /** What the rep asks back. */
  ask: string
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
    means: 'a cheaper tool does it, their own person will do it, or they will do it themselves',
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
}

/** One pushback on a live call: the owner's words, and when they were said (seconds into the recording). */
export type Pushback = { kind: PushbackKind; quote: string; at: number }

/** What a model heard, before its words are checked. */
export type HeardPushback = Pick<Pushback, 'kind' | 'quote'>

/** The call's pushbacks with the new ones. One is kept only when the owner said its words, and once however often it is reported. */
export function addPushbacks(have: Pushback[], heard: HeardPushback[], lines: Line[]): Pushback[] {
  const theirs = lines.filter((l) => !l.rep)
  const out = [...have]
  for (const { kind, quote } of heard) {
    // The newest line the words start in, because an owner may say the same thing twice.
    let from = theirs.length - 1
    while (from >= 0 && !wasSaid(quote, theirs.slice(from).map((l) => l.text))) from--
    if (from < 0 || !PUSHBACK_KINDS.includes(kind)) continue
    const { at } = theirs[from]!
    if (!out.some((p) => p.kind === kind && p.at === at)) out.push({ kind, quote, at })
  }
  return out.sort((a, b) => a.at - b.at)
}

/** How long the rep's screen keeps a pushback up, in seconds of the call. */
export const PUSHBACK_SECONDS = 90

/** The pushback to answer now, with the org's own answer when it saved one, else the question to ask back. Null once the call has moved on. */
export function openPushback(pushbacks: Pushback[], now: number, answers: TeamAnswers = {}) {
  const last = pushbacks.at(-1)
  if (!last || now - last.at > PUSHBACK_SECONDS) return null
  const { name, ask } = PUSHBACKS[last.kind]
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
