import type { PageBlocks } from './page-blocks.ts'

/** What owners ask before they hand over their accounts, as the page asks it. The agency answers each once, in Settings. */
export const KEEP_QUESTIONS = {
  accounts: 'Whose Name Are The Accounts In?',
  data: 'How Do You Get Your Data Out?',
  cancel: 'How Do You Cancel?',
  cover: 'Who Covers When We Are Away?',
} as const
export type KeepKey = keyof typeof KEEP_QUESTIONS
export const KEEP_KEYS = Object.keys(KEEP_QUESTIONS) as KeepKey[]

/** The agency's answers in its own words. A question not in here has none. */
export type KeepAnswers = Partial<Record<KeepKey, string>>

/** The page's parts with the agency's answers as they are now, word for word. With no answers there is no such part. */
export function withKeeps(blocks: PageBlocks, answers: KeepAnswers): PageBlocks {
  const { keeps: _old, ...rest } = blocks
  const keeps = KEEP_KEYS.flatMap((key) => (answers[key] ? [{ question: KEEP_QUESTIONS[key], answer: answers[key], source: `Your answer in Settings: ${KEEP_QUESTIONS[key]}` }] : []))
  return keeps.length ? { ...rest, keeps } : rest
}
