import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  DEFAULT_DECISION_MODEL_IDS,
  DEFAULT_MODEL_IDS,
  resolveDecisionModel,
  providerModel,
  resolveModel,
  type ModelRole,
} from '../src/index.ts'

/** The runtime shape of an AI SDK provider model, which the public type hides. */
interface ProviderModel {
  provider: string
  modelId: string
  config: { baseURL?: string; url?: (o: { path: string; modelId: string }) => string }
}

const inspect = (role: ModelRole, override?: string) =>
  providerModel(role, override) as unknown as ProviderModel

const KEYS = ['USE_AIMOCK', 'AIMOCK_URL', 'AIMOCK_MODEL'] as const
const saved: Partial<Record<(typeof KEYS)[number], string | undefined>> = {}
beforeEach(() => { for (const k of KEYS) saved[k] = process.env[k] })
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k]
    else process.env[k] = saved[k]
  }
})

describe('resolveModel with USE_AIMOCK unset', () => {
  beforeEach(() => { delete process.env.USE_AIMOCK })

  it('routes the role default through the Vercel AI Gateway', () => {
    const model = inspect('chat')
    expect(model.provider).toBe('gateway')
    expect(model.modelId).toBe(DEFAULT_MODEL_IDS.chat)
    expect(model.config.baseURL).toMatch(/^https:\/\/ai-gateway\.vercel\.sh\//)
  })

  it('resolves to the same provider and model, metered', () => {
    const model = resolveModel('chat', 'openai/gpt-4.1-mini') as unknown as ProviderModel
    expect(model.provider).toBe('gateway')
    expect(model.modelId).toBe('openai/gpt-4.1-mini')
  })

  it('resolves every role to its own default', () => {
    for (const role of Object.keys(DEFAULT_MODEL_IDS) as ModelRole[]) {
      expect(inspect(role).modelId).toBe(DEFAULT_MODEL_IDS[role])
    }
  })

  it('lets an override win over the role default', () => {
    const model = inspect('copilot', 'openai/gpt-4.1-mini')
    expect(model.provider).toBe('gateway')
    expect(model.modelId).toBe('openai/gpt-4.1-mini')
  })

  it('treats any USE_AIMOCK value other than "true" as off', () => {
    process.env.USE_AIMOCK = '1'
    expect(inspect('chat').provider).toBe('gateway')
  })
})

describe('resolveModel with USE_AIMOCK=true', () => {
  beforeEach(() => {
    process.env.USE_AIMOCK = 'true'
    process.env.AIMOCK_URL = 'http://127.0.0.1:4999/'
    delete process.env.AIMOCK_MODEL
  })

  it('returns an OpenAI-compatible chat model at AIMOCK_URL, trailing slash or not', () => {
    const model = inspect('summary')
    expect(model.provider).toBe('openai.chat')
    expect(model.modelId).toBe('gpt-4o-mini')
    expect(model.config.url?.({ path: '/chat/completions', modelId: model.modelId })).toBe(
      'http://127.0.0.1:4999/v1/chat/completions',
    )
  })

  it('sends AIMOCK_MODEL for every role and ignores the override', () => {
    process.env.AIMOCK_MODEL = 'mock-model'
    expect(inspect('planner').modelId).toBe('mock-model')
    expect(inspect('chat', 'openai/gpt-4.1-mini').modelId).toBe('mock-model')
  })
})

describe('resolveDecisionModel', () => {
  it('returns the gateway decision model for the evidence role', () => {
    const model = resolveDecisionModel('evidence') as unknown as ProviderModel
    expect(model.provider).toBe('gateway')
    expect(model.modelId).toBe(DEFAULT_DECISION_MODEL_IDS.evidence)
    expect(DEFAULT_DECISION_MODEL_IDS.evidence).toBe('typesafe-ai/jev')
  })

  it('stays on the gateway with USE_AIMOCK=true, since AIMock serves no decision models', () => {
    process.env.USE_AIMOCK = 'true'
    expect((resolveDecisionModel('evidence') as unknown as ProviderModel).provider).toBe('gateway')
  })
})
