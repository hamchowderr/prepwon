/** What an agency's calls were met with, gathered by kind, and its own answers. Browser-safe. */
import type { DealStage } from './deal.ts'
import { PUSHBACK_KINDS, type PushbackKind, type ReviewedPushback } from './pushback.ts'

/** An org's own answer to each kind it saved one for. */
export type TeamAnswers = Partial<Record<PushbackKind, string>>

/** One pushback from a real call, with who it was and how the deal went (null while nobody has said). */
export type CallPushback = ReviewedPushback & { callId: string; bookingId: string; who: string; at: string | null; stage: DealStage | null }

const RANK: Record<DealStage, number> = { won: 0, open: 1, no_show: 1, not_fit: 1, lost: 2 }
const rank = (p: CallPushback) => RANK[p.stage ?? 'open']

/** Every kind heard, the most heard first; within one, replies from won deals first, then the order given. */
export function answersByKind(pushbacks: CallPushback[]): { kind: PushbackKind; heard: CallPushback[]; won: number }[] {
  return PUSHBACK_KINDS.map((kind) => {
    const heard = pushbacks.filter((p) => p.kind === kind)
    return { kind, heard: heard.sort((a, b) => rank(a) - rank(b)), won: heard.filter((p) => p.stage === 'won').length }
  })
    .filter((k) => k.heard.length > 0)
    .sort((a, b) => b.heard.length - a.heard.length)
}
