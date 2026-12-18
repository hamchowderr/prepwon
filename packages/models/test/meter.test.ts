import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { describe, expect, it } from 'vitest'

import { metered } from '../src/meter.ts'
import { type ModelMeter, withModelMeter } from '../src/index.ts'

const usage = { inputTokens: { total: 30, noCache: 30, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 12, text: 12, reasoning: 0 } }
const mock = () =>
  new MockLanguageModelV4({
    doGenerate: { content: [{ type: 'text', text: 'hi' }], finishReason: { unified: 'stop', raw: 'stop' }, usage, warnings: [] },
    doStream: {
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start', id: '1' },
          { type: 'text-delta', id: '1', delta: 'hi' },
          { type: 'text-end', id: '1' },
          { type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage },
        ],
      }),
    },
  })

function recorder(refuse = false) {
  const log: string[] = []
  const meter: ModelMeter = {
    before: async () => {
      log.push('before')
      if (refuse) throw new Error('capped')
    },
    after: async (tokens) => {
      log.push(`after ${tokens}`)
    },
  }
  return { log, meter }
}

const call = { prompt: [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'hello' }] }] }

describe('metered models', () => {
  it('asks before each call and counts input plus output tokens', async () => {
    const { log, meter } = recorder()
    const model = metered(mock())
    await withModelMeter(meter, () => model.doGenerate(call))
    expect(log).toEqual(['before', 'after 42'])
  })

  it('counts a streamed call when its finish part arrives', async () => {
    const { log, meter } = recorder()
    const model = metered(mock())
    const { stream } = await withModelMeter(meter, () => model.doStream(call))
    expect(log).toEqual(['before'])
    const reader = stream.getReader()
    while (!(await reader.read()).done) {}
    expect(log).toEqual(['before', 'after 42'])
  })

  it('refuses the call when the meter says no, and never reaches the model', async () => {
    const { meter } = recorder(true)
    const inner = mock()
    await expect(withModelMeter(meter, () => metered(inner).doGenerate(call))).rejects.toThrow('capped')
    expect(inner.doGenerateCalls).toHaveLength(0)
  })

  it('runs unmetered outside a meter', async () => {
    const inner = mock()
    await metered(inner).doGenerate(call)
    expect(inner.doGenerateCalls).toHaveLength(1)
  })

  it('keeps the answer when saving the count fails', async () => {
    const meter: ModelMeter = { before: async () => {}, after: async () => Promise.reject(new Error('db down')) }
    const result = await withModelMeter(meter, () => metered(mock()).doGenerate(call))
    expect(result.content).toEqual([{ type: 'text', text: 'hi' }])
  })
})
