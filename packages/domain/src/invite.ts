/**
 * Reads who booked and their website from a calendar invite. Booking tools put
 * the form's questions and answers in the event's description, one per line or
 * as "Question: answer", and list each person as a name above an email.
 * Browser-safe: no Node imports.
 */
import { isPersonalEmail, normalizeSite } from './booking-intake.ts'

export interface InviteDetails {
  name: string | null
  website: string | null
}

/** Hosts that are never a prospect's own site: meeting apps, booking tools, calendars, link shorteners and social profiles. */
const NOT_A_SITE = [
  'zoom.us', 'zoomgov.com', 'google.com', 'goo.gl', 'g.co', 'microsoft.com', 'live.com', 'office.com', 'office365.com', 'outlook.com', 'aka.ms', 'webex.com', 'whereby.com', 'jit.si',
  'calendly.com', 'cal.com', 'savvycal.com', 'tidycal.com', 'acuityscheduling.com', 'squarespacescheduling.com', 'as.me', 'zoho.com', 'zohobookings.com', 'zcal.co', 'hubspot.com', 'hubspotlinks.com',
  'gohighlevel.com', 'leadconnectorhq.com', 'msgsndr.com', 'youcanbook.me', 'oncehub.com', 'setmore.com', 'simplybook.me', 'chilipiper.com', 'reclaim.ai', 'lu.ma', 'luma.com', 'eventbrite.com',
  'apple.com', 'bit.ly', 'tinyurl.com', 't.co', 'wa.me', 'whatsapp.com', 't.me', 'linkedin.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'youtube.com', 'youtu.be', 'tiktok.com',
]
/** A question that asks for the business's website. */
const ASKS_SITE = /\b(web\s?-?(site|page|address)|site|url|domain|homepage)\b/i
/** A link that changes or cancels the booking, whoever hosts it. */
const MANAGES_BOOKING = /cancel|resched|unsubscribe/i
const PERSON = /^\p{L}[\p{L}\p{M}'’.\- ]{0,98}[\p{L}\p{M}.]$/u

const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`)

/** An invite's text with its markup gone: a line per line, and each link's address kept beside its words. */
export function plainInvite(html: string): string {
  return html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, words: string) => (/^(https?:|www\.)/i.test(words.trim()) || !/^https?:/i.test(href) ? words : `${words} ${href}`))
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/gi, '&')
}

/** The address as a prospect's website, or null when it is a tool's, a social profile's or the company's own. */
function asSite(value: string, ownDomains: string[]): string | null {
  const site = normalizeSite(value.replace(/[.,;)]+$/, ''))
  if (!site) return null
  let url: URL
  try {
    url = new URL(site)
    const wrapped = under(url.hostname, 'google.com') && url.pathname === '/url' ? (url.searchParams.get('q') ?? url.searchParams.get('url')) : null
    if (wrapped) return asSite(wrapped, ownDomains)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  if ([...NOT_A_SITE, ...ownDomains].some((d) => under(host, d.toLowerCase()))) return null
  return MANAGES_BOOKING.test(url.pathname) ? null : site
}

/** What a person typed as a business's website, tidied; null when it is not one: a mail provider, a social profile or a booking tool. */
export function typedSite(value: string): string | null {
  const site = asSite(value.trim(), [])
  if (!site || !URL.canParse(site)) return null
  const host = new URL(site).hostname.replace(/^www\./, '')
  return isPersonalEmail(`x@${host}`) ? null : site
}

/**
 * The guest's name and website, as the invite gives them. An answer to a
 * website question counts for anyone. For a guest with a personal email, a
 * link elsewhere in the invite counts too, when it is the only site there.
 */
export function readInvite(text: string, guestEmail: string, ownDomains: string[] = []): InviteDetails {
  const lines = plainInvite(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const email = guestEmail.toLowerCase()

  const at = lines.findIndex((l) => l.toLowerCase() === email)
  const above = at > 0 ? lines[at - 1]! : ''
  const name = PERSON.test(above) ? above : null

  for (const [i, line] of lines.entries()) {
    const m = /^(.{2,160}?[:?])[:\s]*(.*)$/.exec(line)
    if (!m || /^https?:$/i.test(m[1]!) || !ASKS_SITE.test(m[1]!)) continue
    const answer = m[2] || lines[i + 1] || ''
    const site = answer.split(/[\s,]+/).map((word) => asSite(word, ownDomains)).find(Boolean)
    if (site) return { name, website: site }
  }

  if (!isPersonalEmail(email)) return { name, website: null }
  const links = lines.flatMap((l) => l.match(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi) ?? [])
  const sites = new Map(links.flatMap((l) => {
    const site = asSite(l, ownDomains)
    return site ? [[new URL(site).hostname.replace(/^www\./, ''), site] as const] : []
  }))
  return { name, website: sites.size === 1 ? [...sites.values()][0]! : null }
}
