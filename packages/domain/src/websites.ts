/** Reading a business's website from what people type and from their email. */

const URLISH = /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i

/** Email domains people use for themselves, not their business. */
const PERSONAL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com',
  'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'mail.com', 'zoho.com', 'yandex.com', 'comcast.net', 'att.net', 'verizon.net', 'sbcglobal.net',
])

export const isPersonalEmail = (email: string) => PERSONAL.has((email.split('@')[1] ?? '').toLowerCase())

/** `acme.com`, `www.acme.com/` or `http://acme.com` as `https://acme.com`. */
export function normalizeSite(value: string): string | null {
  const v = value.trim().replace(/\/+$/, '')
  if (!URLISH.test(v)) return null
  return /^https?:\/\//i.test(v) ? v.replace(/^http:/i, 'https:') : `https://${v}`
}
