import { describe, expect, it } from 'vitest'

import { isPersonalEmail, normalizeSite } from '../src/websites.ts'

describe('websites', () => {
  it('knows a personal email from a work one', () => {
    expect(isPersonalEmail('a@Gmail.com')).toBe(true)
    expect(isPersonalEmail('a@acme.com')).toBe(false)
  })

  it('normalises a website and refuses what is not one', () => {
    expect(normalizeSite('http://acme.com/')).toBe('https://acme.com')
    expect(normalizeSite('acme')).toBeNull()
    expect(normalizeSite('mailto:a@acme.com')).toBeNull()
  })
})
