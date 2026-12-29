import { expect, it } from 'vitest'
import { applyExtraction, type CallState, type Extraction, newCall, prospectView, repView } from '../src/index.ts'

const heard = (booked?: string | null): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], booked, step: 0, askNext: { question: 'What is the goal?', reason: '', alternates: [] } })
const call: CallState = { ...newCall(), showMath: true, transcript: [
  { speaker: 'Sam', text: 'Was it the ad that made you book?', at: 2, rep: true },
  { speaker: 'Dana', text: 'No, a neighbor told me about you.', at: 5, rep: false },
] }

it('keeps what made them book in their own words, the first time they say it', () => {
  const s = applyExtraction(call, heard('a neighbor told me about you'), 2)
  expect(repView(s, [], null).booked).toMatchObject({ quote: 'a neighbor told me about you' })
  expect(applyExtraction(s, heard('told me about you'), 2).booked).toEqual(s.booked)
  // The rep's words, and words nobody said.
  for (const q of ['the ad that made you book', 'I saw your video']) expect(applyExtraction(call, heard(q), 2).booked).toBeNull()
})

it('opens a call saved before it was heard, and never shows it to the prospect', () => {
  const { booked: _, ...old } = call
  expect(applyExtraction(old, heard(), 2).booked).toBeNull()
  expect(JSON.stringify(prospectView(applyExtraction(old, heard('a neighbor told me about you'), 2)))).not.toContain('neighbor')
})
