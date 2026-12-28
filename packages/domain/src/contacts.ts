/**
 * The people a builder already knows, to find a first client through: how close
 * each one is, who to write to today, and a draft message for each group.
 * Nothing here sends anything or looks anyone up.
 */

/** How close someone is, closest first. */
export const CLOSENESS = ['close', 'know', 'while'] as const
export type Closeness = (typeof CLOSENESS)[number]

export const CLOSENESS_NAMES: Record<Closeness, string> = { close: 'Close', know: 'Know Well', while: 'Been A While' }

export const CLOSENESS_HINTS: Record<Closeness, string> = {
  close: 'Family, friends and people you talk to often',
  know: 'Past coworkers, clients and classmates',
  while: 'People you have not talked to lately',
}

/** A message a builder sends: a first one per group, and one follow-up. */
export type DraftKind = Closeness | 'follow'
export const DRAFT_KINDS: readonly DraftKind[] = [...CLOSENESS, 'follow']

export interface Contact {
  id: string
  /** Empty when only an email is known. */
  name: string
  email: string | null
  phone: string | null
  /** Their LinkedIn profile. */
  link: string | null
  /** Null until the builder says how close they are. */
  closeness: Closeness | null
  writtenAt: string | null
  followedUpAt: string | null
  repliedAt: string | null
}

/** Someone read from a contacts file or typed in. The first email and phone are the ones kept. */
export interface FoundContact {
  name: string
  emails: string[]
  phones: string[]
  link: string | null
}

/** Messages a day, so each one can be personal. */
export const DAILY_MESSAGES = 10
/** Days without a reply before the one follow-up. */
export const FOLLOW_UP_DAYS = 10

const HOUR = 3_600_000

export type ContactStage = 'sort' | 'write' | 'waiting' | 'replied'

export function contactStage(c: Contact): ContactStage {
  if (c.repliedAt) return 'replied'
  if (c.writtenAt) return 'waiting'
  return c.closeness ? 'write' : 'sort'
}

/** One follow-up, ten days after the first message, and never to someone who replied. */
export function followUpDue(c: Contact, now: Date): boolean {
  return !!c.writtenAt && !c.followedUpAt && !c.repliedAt && now.getTime() - Date.parse(c.writtenAt) >= FOLLOW_UP_DAYS * 24 * HOUR
}

/** Who to write to today: follow-ups first, then new messages, closest people first. */
export function writeToday(contacts: Contact[], now: Date): { done: number; next: Contact[] } {
  // The server does not know the reader's midnight. A message from the last 12 hours counts as today's.
  const recent = (at: string | null) => !!at && now.getTime() - Date.parse(at) < 12 * HOUR
  const done = contacts.filter((c) => recent(c.writtenAt) || recent(c.followedUpAt)).length
  const due = contacts.filter((c) => followUpDue(c, now)).sort((a, b) => a.writtenAt!.localeCompare(b.writtenAt!))
  const fresh = CLOSENESS.flatMap((group) => contacts.filter((c) => c.closeness === group && contactStage(c) === 'write'))
  return { done, next: [...due, ...fresh].slice(0, Math.max(0, DAILY_MESSAGES - done)) }
}

/** What the builder says about their work. Drafts are written from it. */
export interface AboutWork {
  /** "automations that …", after "I'm working on". */
  what: string
  /** Their own reason, in a sentence. */
  why: string
  /** "dental practices with 5 to 20 staff", after "I'd like to help". */
  who: string
}

export const NO_ABOUT: AboutWork = { what: '', why: '', who: '' }

/** Stands for the person's first name in a draft. */
export const FIRST_NAME = '[First Name]'

const bare = (text: string) => text.trim().replace(/[.\s]+$/, '')
const sentence = (text: string) => (text.trim() ? (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`) : '')

/** The message Prepwon writes for a group, or for the follow-up: news and a question, never a pitch. */
export function draftFor(kind: DraftKind, about: AboutWork): string {
  const what = bare(about.what) || 'automations that take routine work off small businesses, like answering new inquiries and following up on quotes'
  const who = bare(about.who) || 'small local businesses'
  const why = sentence(about.why)
  const lines: Record<DraftKind, (string | false)[]> = {
    close: [
      `Hi ${FIRST_NAME}, I have some news. I'm working on ${what}.`,
      why,
      `I'd like to help ${who}. Who do you know that I should talk to? A name or two is plenty, and no pressure if nobody comes to mind.`,
    ],
    know: [
      `Hi ${FIRST_NAME}, I hope work is going well. A quick update from me: I'm working on ${what}.`,
      why,
      `The people I'd like to help are ${who}. Does anyone you know come to mind? An introduction or just a name would mean a lot.`,
    ],
    while: [
      `Hi ${FIRST_NAME}, it's been a while, and I hope you're doing well. How have things been?`,
      [`On my side, I'm working on ${what}.`, why].filter(Boolean).join(' '),
      `If you ever talk to ${who}, I'd be glad to hear who comes to mind. Either way, it would be good to catch up.`,
    ],
    follow: [
      `Hi ${FIRST_NAME}, I wanted to make sure my last note reached you.`,
      `I'm still looking to meet ${who}. If someone comes to mind, a name is all I need. If not, no problem at all.`,
    ],
  }
  return lines[kind].filter(Boolean).join('\n\n')
}

/** A draft with the person's own first name in it. */
export const messageFor = (draft: string, name: string) => draft.replaceAll(FIRST_NAME, name.trim().split(/\s+/)[0] || 'there')

const plain = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ')

/** What makes two entries the same person: an email, a profile, a phone with the same first name, or the same full name. */
function keysOf({ name, emails, phones, link }: FoundContact): string[] {
  const n = plain(name)
  const details = emails.length + phones.length > 0 || link
  return [
    ...emails.map((e) => `email ${plain(e)}`),
    // A household or an office shares one number, so it takes the first name too.
    ...phones.map((p) => `phone ${p.replace(/\D/g, '').slice(-10)} ${n.split(' ')[0]}`),
    ...(link ? [`link ${plain(link).replace(/\/+$/, '')}`] : []),
    ...(n && (n.includes(' ') || !details) ? [`name ${n}`] : []),
  ]
}

export interface MergedContacts {
  /** People not on the list yet, each once. */
  add: FoundContact[]
  /** Details the file has and someone on the list lacks. */
  fill: { id: string; email: string | null; phone: string | null; link: string | null }[]
  /** How many people in the file were on the list already. */
  already: number
}

/** Joins people from a file with the list, so nobody is on it twice. */
export function mergeContacts(list: Contact[], found: FoundContact[]): MergedContacts {
  type Entry = FoundContact & { id: string | null; mine: Contact | null; found: boolean }
  const entries: Entry[] = [
    ...list.map((c) => ({ id: c.id, mine: c, found: false, name: c.name, emails: c.email ? [c.email] : [], phones: c.phone ? [c.phone] : [], link: c.link })),
    ...found.map((f) => ({ ...f, id: null, mine: null, found: true })),
  ]
  // Entries that share any key end up under one first entry, however many steps apart they are.
  const first = entries.map((_, i) => i)
  const root = (i: number): number => {
    while (first[i] !== i) i = first[i] = first[first[i]!]!
    return i
  }
  const seen = new Map<string, number>()
  entries.forEach((entry, i) => {
    for (const key of keysOf(entry)) {
      const other = seen.get(key)
      if (other === undefined) seen.set(key, i)
      else {
        const [a, b] = [root(other), root(i)]
        first[Math.max(a, b)] = Math.min(a, b)
      }
    }
  })
  const groups = new Map<number, Entry[]>()
  entries.forEach((entry, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), entry]))

  const merged: MergedContacts = { add: [], fill: [], already: 0 }
  for (const group of groups.values()) {
    if (!group.some((e) => e.found)) continue
    const emails = [...new Set(group.flatMap((e) => e.emails.map((x) => x.trim())))]
    const phones = [...new Set(group.flatMap((e) => e.phones.map((x) => x.trim())))]
    const link = group.find((e) => e.link)?.link ?? null
    const mine = group.find((e) => e.mine)?.mine
    if (!mine) {
      merged.add.push({ name: group.find((e) => e.name.trim())?.name.trim() ?? '', emails, phones, link })
      continue
    }
    merged.already++
    const next = { id: mine.id, email: mine.email ?? emails[0] ?? null, phone: mine.phone ?? phones[0] ?? null, link: mine.link ?? link }
    if (next.email !== mine.email || next.phone !== mine.phone || next.link !== mine.link) merged.fill.push(next)
  }
  return merged
}
