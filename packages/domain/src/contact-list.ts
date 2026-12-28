/**
 * Counts what is sitting in an owner's contact export: who is interested,
 * active or past for each service, and which of them nobody went back to.
 * Only counts and service names come out, never a person. Browser-safe, so the
 * file is read on the rep's own computer and goes nowhere.
 */

export const PEOPLE_STAGES = ['interested', 'active', 'past', 'unsorted'] as const
export type PeopleStage = (typeof PEOPLE_STAGES)[number]
export type StageCounts = Record<PeopleStage, number>

/** A check is null when the file has no column to answer it from. */
export type ContactCounts = {
  /** People, with records of the same person counted once. */
  people: number
  stages: StageCounts
  /** The services most people are in, largest first. */
  services: ({ name: string } & StageCounts)[]
  /** Interested people added over `QUIET_DAYS` ago with no contact since then. */
  oldLeads: number | null
  /** Past customers with no contact in `QUIET_DAYS`. */
  pastQuiet: number | null
  /** People whose tags disagree with each other or with what they bought. */
  conflicts: number | null
  /** Tags only one person has. */
  loneTags: number | null
  /** Records that repeat a person already in the list. */
  duplicates: number | null
  /** People who were emailed although the list says they did not sign up. */
  emailedNoSignup: number | null
}

export const QUIET_DAYS = 90
/** Bought within this many days counts as an active customer. */
export const ACTIVE_DAYS = 365
export const MAX_CONTACT_SERVICES = 5
/** A service fewer people than this are in is left out: a tag that rare may describe one person. */
const FEWEST_IN_SERVICE = 3
const DAY = 86_400_000

type Row = Record<string, string | undefined>
type Column = 'email' | 'phone' | 'name' | 'tags' | 'status' | 'products' | 'spent' | 'boughtAt' | 'addedAt' | 'contactedAt' | 'emailed' | 'signup' | 'optOut'

/** Column names as the usual CRM exports write them, tried in this order. */
const HEADERS: [Column, RegExp][] = [
  ['optOut', /opt(ed)? ?out|unsubscribed|do not (email|contact)/],
  ['signup', /subscri|consent|opt(ed)? ?in\b|marketing (status|emails?)|accepts/],
  ['emailed', /emails? (sent|delivered)|last (email|campaign)|times emailed/],
  ['email', /^(primary |contact |work )?e ?mail( address)?( 1)?$/],
  ['phone', /^(primary |contact )?(phone|mobile|cell)( (number|phone))?( 1)?$/],
  ['name', /^(full |first |last |contact |customer |display )?name$/],
  ['boughtAt', /(last|latest|most recent) (order|purchase|sale|job|invoice|payment)|^(order|purchase) date$/],
  ['products', /(products?|items?|services?) (purchased|bought|ordered)|purchased (products?|items?|services?)|^(products?|purchases?)$/],
  ['spent', /(total|amount) (spent|spend|sales|revenue|paid|orders?)|lifetime (value|spend)|^(orders?|orders? count|number of (orders|purchases))$/],
  ['contactedAt', /last (contact(ed)?|activity|messaged?|engagement|called|call|touch)/],
  ['addedAt', /^(date )?(created|added)( (at|on|date))?$|^(create|sign ?up) date$/],
  ['tags', /^(tags?|labels?|lists?|segments?|groups?|lifecycle stage|(contact|customer) type|lead status)$/],
  ['status', /^status$/],
]

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const split = (s: string) => s.split(/[,;|\n]+/).map((x) => x.trim()).filter(Boolean)
const YES = /^(yes|y|true|1|subscribed|opted in|confirmed|granted)$/
const NO = /^(no|n|false|0|(un|non|not |never )subscribed|not opted in|opted out|denied|cleaned)$/

function readDate(text: string | undefined, dayFirst: boolean): number | null {
  if (!text?.trim()) return null
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/.exec(text.trim())
  if (!m) {
    const at = /\d{4}/.test(text) ? Date.parse(text) : NaN
    return Number.isNaN(at) ? null : at
  }
  const [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const [day, month] = dayFirst ? [a, b] : [b, a]
  return month > 12 ? null : Date.UTC(y < 100 ? 2000 + y : y, month - 1, day)
}

type Said = 'interested' | 'active' | 'past' | 'customer'
/** What a tag says about someone. "Customer" alone does not say whether they still are one. */
const SAYS: [Said, RegExp][] = [
  ['past', /\b(past|former|lapsed|inactive|cancell?ed|churned|previous|ex)\b/],
  ['interested', /\b(interested|leads?|prospects?|enquir(y|ed|ies)|inquir(y|ed|ies)|quoted?|estimates?)\b/],
  ['active', /\b(active|current|member)\b/],
  ['customer', /\b(customers?|clients?|buyers?|purchased|bought)\b/],
]
const FILLER = /\b(offering|service|status|stage|customers?|clients?)\b/g

/** "Roof Repair - Past" is past for "roof repair"; "Lead" is interested, for no service named. */
function readTag(tag: string): { said: Said; service: string; name: string } | null {
  const words = plain(tag)
  const hit = SAYS.find(([, re]) => re.test(words))
  if (!hit) return null
  const service = words.replace(hit[1], ' ').replace(FILLER, ' ').replace(/ +/g, ' ').trim()
  // An address or a number in a tag is one person's: it keeps no name to show.
  return { said: hit[0], service, name: isServiceName(tag) ? titled(service) : '' }
}
const titled = (s: string) => s.replace(/(^| )\p{L}/gu, (c) => c.toUpperCase())

/** Every record of one person, put together. */
type Person = { tags: Set<string>; products: Map<string, string>; bought: boolean; neverBought: boolean; boughtAt: number | null; addedAt: number | null; contactedAt: number | null; emailed: boolean; refused: boolean; signedUp: boolean }

const latest = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b))
const none = (): StageCounts => ({ interested: 0, active: 0, past: 0, unsorted: 0 })
const amount = (s: string) => (/^[^\d-]{0,4}[\d,. ]+[^\d]{0,4}$/.test(s) ? Number(s.replace(/[^\d.]/g, '')) : NaN)

/** Whether these words are a contact's name, or hold a full one ("Referred By Dana Ortiz"). */
function namesSomeone(words: string, names: Set<string>): boolean {
  const all = words.split(' ')
  return names.has(words) || all.some((_, i) => all.some((_, j) => j > i && names.has(all.slice(i, j + 1).join(' '))))
}

/** Groups records with the same email, or the same phone when their emails do not say otherwise. */
function samePeople(rows: Row[], emailsIn: (r: Row) => string[], phonesIn: (r: Row) => string[]): number[] {
  const group = rows.map((_, i) => i)
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)))
  const byEmail = new Map<string, number>()
  const byPhone = new Map<string, number>()
  const emailOf = rows.map((r) => emailsIn(r)[0] ?? null)
  rows.forEach((r, i) => {
    for (const e of emailsIn(r)) {
      if (byEmail.has(e)) group[root(i)] = root(byEmail.get(e)!)
      else byEmail.set(e, i)
    }
  })
  rows.forEach((r, i) => {
    for (const p of phonesIn(r)) {
      const other = byPhone.get(p)
      if (other === undefined) byPhone.set(p, i)
      // Two emails on one phone are more likely a household than one person.
      else if (!emailOf[i] || !emailOf[other]) group[root(i)] = root(other)
    }
  })
  return rows.map((_, i) => root(i))
}

/** Counts a contact export, or says why it cannot be counted. */
export function countContacts(rows: Row[], now: Date = new Date()): { counts: ContactCounts } | { error: string } {
  const columns = new Map<Column, string[]>()
  for (const header of new Set(rows.slice(0, 50).flatMap((r) => Object.keys(r)))) {
    const hit = HEADERS.find(([, re]) => re.test(plain(header)))
    if (hit) columns.set(hit[0], [...(columns.get(hit[0]) ?? []), header])
  }
  const values = (r: Row, c: Column) => (columns.get(c) ?? []).map((h) => r[h]?.trim() ?? '').filter(Boolean)
  // "Status" is whether they signed up in some exports, and lead or customer in others.
  const status = columns.get('status')
  if (status) {
    const signup = rows.some((r) => values(r, 'status').some((v) => /subscribed/i.test(v)))
    columns.set(signup ? 'signup' : 'tags', [...(columns.get(signup ? 'signup' : 'tags') ?? []), ...status])
  }
  const has = (...c: Column[]) => c.some((x) => columns.has(x))
  if (!rows.length) return { error: 'There is nobody in that file.' }
  if (!has('email', 'phone')) return { error: 'That file has no email or phone column. Export the contacts with their column names in the first row.' }
  if (!has('tags', 'products', 'spent', 'boughtAt')) return { error: 'That file has no tags and no purchases, so nobody can be sorted. Export the contacts with either one.' }

  const dates = (['boughtAt', 'addedAt', 'contactedAt', 'emailed'] as const).flatMap((c) => columns.get(c) ?? [])
  // A date like 25/03/2026 shows the whole column puts the day first.
  const dayFirst = new Set(dates.filter((h) => rows.some((r) => Number(/^(\d{1,2})[/.-]\d{1,2}[/.-]\d/.exec(r[h]?.trim() ?? '')?.[1]) > 12)))
  const when = (r: Row, c: Column) => (columns.get(c) ?? []).reduce<number | null>((at, h) => latest(at, readDate(r[h], dayFirst.has(h))), null)

  const emails = (r: Row) => values(r, 'email').map((v) => v.toLowerCase())
  const phones = (r: Row) => values(r, 'phone').map((v) => v.replace(/\D/g, '').slice(-10)).filter((v) => v.length >= 7)
  const groups = samePeople(rows, emails, phones)
  const people = new Map<number, Person>()
  const tagUse = new Map<string, Set<number>>()
  const names = new Set<string>()
  rows.forEach((r, i) => {
    const id = groups[i]!
    const p = people.get(id) ?? { tags: new Set(), products: new Map(), bought: false, neverBought: false, boughtAt: null, addedAt: null, contactedAt: null, emailed: false, refused: false, signedUp: false }
    people.set(id, p)
    for (const n of [...values(r, 'name'), values(r, 'name').join(' ')]) if (n) names.add(plain(n))
    for (const t of values(r, 'tags').flatMap(split)) {
      p.tags.add(t)
      const key = plain(t)
      tagUse.set(key, (tagUse.get(key) ?? new Set()).add(id))
    }
    for (const v of values(r, 'products').flatMap(split)) {
      const n = amount(v)
      if (Number.isNaN(n)) p.products.set(plain(v), v)
      p.bought ||= Number.isNaN(n) || n > 0
      p.neverBought ||= n === 0
    }
    for (const v of values(r, 'spent')) {
      const n = amount(v)
      p.bought ||= n > 0
      p.neverBought ||= n === 0
    }
    p.boughtAt = latest(p.boughtAt, when(r, 'boughtAt'))
    p.bought ||= p.boughtAt !== null
    p.addedAt = latest(p.addedAt, when(r, 'addedAt'))
    p.contactedAt = latest(latest(p.contactedAt, when(r, 'contactedAt')), when(r, 'emailed'))
    p.emailed ||= values(r, 'emailed').some((v) => amount(v) !== 0 && !NO.test(plain(v)))
    p.signedUp ||= values(r, 'signup').some((v) => YES.test(plain(v)))
    p.refused ||= values(r, 'signup').some((v) => NO.test(plain(v))) || values(r, 'optOut').some((v) => !NO.test(plain(v)))
  })

  const stages = none()
  const services = new Map<string, { name: string } & StageCounts>()
  let [oldLeads, pastQuiet, conflicts, emailedNoSignup] = [0, 0, 0, 0]
  const quietSince = now.getTime() - QUIET_DAYS * DAY
  for (const p of people.values()) {
    const tags = [...p.tags].map(readTag).filter((t) => t !== null)
    const said = (list: typeof tags) => new Set(list.map((t) => t.said))
    const byDate = p.boughtAt === null ? null : now.getTime() - p.boughtAt <= ACTIVE_DAYS * DAY ? 'active' : 'past'

    /** Purchases first: someone who bought is active, past, or unsorted when nothing says which. */
    const buyer = (s: Set<Said>): PeopleStage => byDate ?? (s.has('active') === s.has('past') ? 'unsorted' : s.has('active') ? 'active' : 'past')
    /** Tags alone, when they agree. */
    const tagged = (s: Set<Said>): PeopleStage => {
      const clear = (['interested', 'active', 'past'] as const).filter((x) => s.has(x))
      return clear.length !== 1 || (s.has('customer') && clear[0] === 'interested') ? 'unsorted' : clear[0]!
    }
    const disagree = (s: Set<Said>) => (s.has('interested') && s.size > 1) || (s.has('active') && s.has('past'))

    let conflict = p.neverBought && !p.bought && tags.some((t) => t.said !== 'interested')
    for (const key of new Set([...p.products.keys(), ...tags.map((t) => t.service)])) {
      const s = said(tags.filter((t) => t.service === key))
      const boughtIt = key === '' ? p.bought : p.products.has(key)
      conflict ||= disagree(s) || (boughtIt && (s.has('interested') || (byDate !== null && s.has(byDate === 'active' ? 'past' : 'active') && p.products.size < 2)))
      if (!key) continue
      const row = services.get(key) ?? { name: p.products.get(key) ?? tags.find((t) => t.service === key)!.name, ...none() }
      services.set(key, row)
      // One recent date over several products does not say which of them it was.
      if (boughtIt) row[byDate === 'active' && p.products.size > 1 ? 'unsorted' : buyer(s)]++
      // They bought something the file does not name: it may have been this.
      else row[p.bought && !p.products.size && s.has('interested') ? 'unsorted' : tagged(s)]++
    }

    const all = said(tags)
    // Interest in one service does not undo being a customer of another.
    const customer = all.has('active') || all.has('past') || all.has('customer')
    if (customer) all.delete('interested')
    const stage = p.bought ? buyer(all) : conflict ? 'unsorted' : all.has('active') ? 'active' : tagged(all)
    stages[stage]++
    if (conflict) conflicts++
    const quiet = p.contactedAt === null || p.contactedAt < quietSince
    if (stage === 'interested' && quiet && p.addedAt !== null && p.addedAt < quietSince) oldLeads++
    if (stage === 'past' && quiet) pastQuiet++
    if (p.emailed && p.refused && !p.signedUp) emailedNoSignup++
  }

  const contacted = has('contactedAt', 'emailed')
  return {
    counts: {
      people: people.size,
      stages,
      services: [...services.entries()]
        .map(([key, s]) => ({ key, s, size: PEOPLE_STAGES.reduce((n, x) => n + s[x], 0) }))
        .filter(({ key, s, size }) => size >= FEWEST_IN_SERVICE && isServiceName(s.name) && !namesSomeone(key, names))
        .sort((a, b) => b.size - a.size || a.key.localeCompare(b.key))
        .slice(0, MAX_CONTACT_SERVICES)
        .map(({ s }) => s),
      oldLeads: contacted && has('addedAt') ? oldLeads : null,
      pastQuiet: contacted ? pastQuiet : null,
      conflicts: has('tags') ? conflicts : null,
      loneTags: has('tags') ? [...tagUse.values()].filter((who) => who.size === 1).length : null,
      duplicates: rows.length - people.size,
      emailedNoSignup: has('emailed') && has('signup', 'optOut') ? emailedNoSignup : null,
    },
  }
}

/** Whether a name can be shown as a service: short, with no email address or phone number in it. */
export const isServiceName = (name: string) => name.length > 0 && name.length <= 60 && !name.includes('@') && !/(\d[^\p{L}]*){7}/u.test(name)
