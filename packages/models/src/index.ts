import { gateway, type GatewayModelId } from '@ai-sdk/gateway'

export type { GatewayModelId }
import { createOpenAI } from '@ai-sdk/openai'

import { metered } from './meter.ts'

export { type ModelMeter, withModelMeter } from './meter.ts'

/**
 * Every model call in Prepwon asks for a role here. A role names the job; this
 * module is the only place that maps a job to a model.
 */
export type ModelRole = 'planner' | 'research' | 'chat' | 'audit' | 'copilot' | 'summary' | 'practice'

/**
 * Default model per role. Code defaults, not environment variables: which model
 * a job uses is a reviewable product decision. Use `override` for one call.
 */
export const DEFAULT_MODEL_IDS: Record<ModelRole, GatewayModelId> = {
  planner: 'anthropic/claude-sonnet-5.5',
  research: 'anthropic/claude-sonnet-5.5',
  audit: 'anthropic/claude-sonnet-5.5',
  chat: 'anthropic/claude-haiku-5.5',
  copilot: 'anthropic/claude-haiku-5.5',
  summary: 'anthropic/claude-haiku-5.5',
  // Speaks as the owner on a practice call, so its first words must come fast.
  practice: 'anthropic/claude-haiku-5.5',
}

const DEFAULT_AIMOCK_URL = 'http://127.0.0.1:4010'
const DEFAULT_AIMOCK_MODEL = 'gpt-4o-mini'

/** `USE_AIMOCK=true` serves every model call from AIMock fixtures; any other value is off. */
export function isAIMockEnabled(): boolean {
  return process.env.USE_AIMOCK === 'true'
}

/** AIMock origin with no trailing slash (`AIMOCK_URL`, default the `aimock` port 4010). */
export function aimockBaseUrl(): string {
  return (process.env.AIMOCK_URL ?? DEFAULT_AIMOCK_URL).replace(/\/$/, '')
}

/**
 * Resolve a role to an AI SDK language model, which Mastra agents take as is.
 * Its calls are metered inside `withModelMeter` (a company's monthly token cap).
 *
 * - Default: the Vercel AI Gateway (`AI_GATEWAY_API_KEY`), one key for every provider.
 * - `USE_AIMOCK=true`: an OpenAI-compatible chat model pointed at AIMock, with one
 *   mock model id (`AIMOCK_MODEL`) for every role, so fixtures stay simple.
 *
 * @param override  A gateway model id (`provider/model`) that wins over the role default.
 */
export function resolveModel(role: ModelRole, override?: GatewayModelId) {
  return metered(providerModel(role, override))
}

/** The provider's own model for a role, before metering. */
export function providerModel(role: ModelRole, override?: GatewayModelId) {
  if (isAIMockEnabled()) {
    const openai = createOpenAI({ baseURL: `${aimockBaseUrl()}/v1`, apiKey: 'mock' })
    return openai.chat(process.env.AIMOCK_MODEL ?? DEFAULT_AIMOCK_MODEL)
  }
  return gateway(override ?? DEFAULT_MODEL_IDS[role])
}

/**
 * A decision role names a yes/no or scoring judgement made by an AI SDK
 * decision model (the gateway's `decisionModel`), not by a language model.
 * `evidence`: does a quote from a page support the value reported for a field.
 */
export type DecisionRole = 'evidence'

/** Default decision model per role, as a gateway id. */
export const DEFAULT_DECISION_MODEL_IDS: Record<DecisionRole, string> = {
  evidence: 'typesafe-ai/jev',
}

/**
 * Resolve a decision role to a gateway decision model (`AI_GATEWAY_API_KEY`).
 *
 * AIMock serves no decision models, so `USE_AIMOCK` does not change this:
 * tests hand the caller a fake decision model instead of calling this.
 */
export function resolveDecisionModel(role: DecisionRole) {
  return gateway.decisionModel(DEFAULT_DECISION_MODEL_IDS[role])
}
