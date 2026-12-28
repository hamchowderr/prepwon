import { describe, expect, it } from 'vitest'
import { CLOSENESS, type Contact, contactStage, DAILY_MESSAGES, DRAFT_KINDS, draftFor, followUpDue, type FoundContact, mergeContacts, messageFor, NO_ABOUT, writeToday } from '../src/index.ts'

const NOW = new Date('2026-12-28T18:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString()
const contact = (id: string, over: Partial<Contact> = {}): Contact => ({ id, name: id, email: null, phone: null, link: null, closeness: 'close', writtenAt: null, followedUpAt: null, repliedAt: null, ...over })
const found = (name: string, over: Partial<FoundContact> = {}): FoundContact => ({ name, emails: [], phones: [], link: null, ...over })

describe('who to write to today', () => {
  it('puts follow-ups first, then the closest people, and leaves out anyone not sorted', () => {
    const list = [contact('unsorted', { closeness: null }), contact('while', { closeness: 'while' }), contact('know', { closeness: 'know' }), contact('close'), contact('due', { writtenAt: daysAgo(10) }), contact('older', { writtenAt: daysAgo(12) })]
    expect(writeToday(list, NOW)).toMatchObject({ done: 0, next: ['older', 'due', 'close', 'know', 'while'].map((id) => ({ id })) })
  })

  it('stops at the day\'s number, counting what was written already', () => {
    const list = Array.from({ length: 20 }, (_, i) => contact(`c${i}`, i < 3 ? { writtenAt: daysAgo(0.1) } : {}))
    const { done, next } = writeToday(list, NOW)
    expect([done, next.length]).toEqual([3, DAILY_MESSAGES - 3])
    expect(writeToday(list.map((c) => ({ ...c, writtenAt: daysAgo(0.1) })), NOW).next).toEqual([])
  })

  it('follows up once, after ten days, and never with someone who replied', () => {
    expect(followUpDue(contact('a', { writtenAt: daysAgo(9.9) }), NOW)).toBe(false)
    expect(followUpDue(contact('a', { writtenAt: daysAgo(10) }), NOW)).toBe(true)
    expect(followUpDue(contact('a', { writtenAt: daysAgo(30), followedUpAt: daysAgo(15) }), NOW)).toBe(false)
    const replied = contact('a', { writtenAt: daysAgo(30), repliedAt: daysAgo(29) })
    expect(followUpDue(replied, NOW)).toBe(false)
    expect(writeToday([replied], NOW).next).toEqual([])
  })

  it('names where each person stands', () => {
    expect([contact('a', { closeness: null }), contact('a'), contact('a', { writtenAt: daysAgo(1) }), contact('a', { writtenAt: daysAgo(2), repliedAt: daysAgo(1) })].map(contactStage)).toEqual(['sort', 'write', 'waiting', 'replied'])
  })
})

describe('drafts', () => {
  it('writes a different message for each group, asking who they know', () => {
    const about = { what: 'a phone system that answers after hours.', why: "My dad's shop kept missing calls", who: 'plumbing companies' }
    const drafts = DRAFT_KINDS.map((k) => draftFor(k, about))
    expect(new Set(drafts).size).toBe(DRAFT_KINDS.length)
    for (const d of drafts) expect(d).toContain('plumbing companies')
    for (const k of CLOSENESS) {
      expect(draftFor(k, about)).toContain("I'm working on a phone system that answers after hours.")
      expect(draftFor(k, about)).toContain("My dad's shop kept missing calls.")
    }
    expect(drafts.join()).not.toContain('..')
  })

  it('reads as a finished message before the builder has said anything', () => {
    for (const k of DRAFT_KINDS) expect(draftFor(k, NO_ABOUT)).not.toMatch(/undefined|\n{3}| {2}/)
  })

  it('uses the first name, or a greeting that needs none', () => {
    expect(messageFor(draftFor('close', NO_ABOUT), 'Dana Ortiz')).toMatch(/^Hi Dana,/)
    expect(messageFor(draftFor('close', NO_ABOUT), '')).toMatch(/^Hi there,/)
  })
})

describe('joining a file with the list', () => {
  it('adds each person once, through any detail they share', () => {
    const { add } = mergeContacts([], [
      found('Dana Ortiz', { emails: ['dana@ridge.example'] }),
      found('D. Ortiz', { phones: ['+1 (555) 010-1234'] }),
      found('D. Ortiz', { emails: ['DANA@ridge.example'], phones: ['555 010 1234'] }),
      found('Dana Ortiz', { emails: ['dana@home.example'] }),
    ])
    expect(add).toEqual([{ name: 'Dana Ortiz', emails: ['dana@ridge.example', 'DANA@ridge.example', 'dana@home.example'], phones: ['+1 (555) 010-1234', '555 010 1234'], link: null }])
  })

  it('keeps apart people who only share a number or a first name', () => {
    const { add } = mergeContacts([], [found('Ann Lee', { phones: ['555 010 1234'] }), found('Bo Lee', { phones: ['555 010 1234'] }), found('Mike', { phones: ['555 010 2222'] }), found('Mike', { phones: ['555 010 3333'] })])
    expect(add).toHaveLength(4)
  })

  it('leaves the list as it is, and only fills in what it lacks', () => {
    const list = [contact('1', { name: 'Dana Ortiz', email: 'dana@ridge.example' }), contact('2', { name: 'Lee Park', email: 'lee@park.example' })]
    const merged = mergeContacts(list, [found('Dana Ortiz', { emails: ['new@ridge.example'], phones: ['555 010 1234'] }), found('Lee Park', { emails: ['lee@park.example'] })])
    expect(merged).toEqual({ add: [], already: 2, fill: [{ id: '1', email: 'dana@ridge.example', phone: '555 010 1234', link: null }] })
  })
})
