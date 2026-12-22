import type { NumberKey } from './levers.ts'

export type FormatOptions = { currency?: string; locale?: string }

/** Whole-unit money, e.g. `$1,235` or `-$1,235`. Currency and locale default to USD, en-US. */
export function money(x: number, { currency = 'USD', locale = 'en-US' }: FormatOptions = {}): string {
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Math.round(Math.abs(x)))
  return x < 0 && Math.round(Math.abs(x)) > 0 ? `-${formatted}` : formatted
}

/** A fraction as a percent with one decimal at most: 0.255 -> `25.5%`. */
export function percent(x: number, { locale = 'en-US' }: Pick<FormatOptions, 'locale'> = {}): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(x * 100)}%`
}

/** One number's value in the form it is spoken: percents, money, or a count. */
export function fmt(lever: NumberKey, x: number, opts: FormatOptions = {}): string {
  if (lever === 'conv' || lever === 'margin' || lever === 'stay') return percent(x, opts)
  if (lever === 'sale') return money(x, opts)
  const locale = opts.locale ?? 'en-US'
  if (lever === 'tx') return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(x)
  return Math.round(x).toLocaleString(locale)
}
