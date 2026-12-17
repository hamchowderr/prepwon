import { AsyncLocalStorage } from 'node:async_hooks'

import { type LanguageModelMiddleware, wrapLanguageModel } from 'ai'

/**
 * Counts model tokens for whoever the work is for. A caller runs its work in
 * `withModelMeter(meter, fn)`; every model call made inside asks `before()`
 * first (which throws to refuse the call) and reports its tokens to `after()`.
 * Outside a meter, calls run unmetered.
 */
export interface ModelMeter {
  before(): Promise<void>
  after(tokens: number): Promise<void>
}

const current = new AsyncLocalStorage<ModelMeter>()

/** Runs `fn` with every model call inside it metered by `meter`. */
export function withModelMeter<T>(meter: ModelMeter, fn: () => T): T {
  return current.run(meter, fn)
}

type Usage = { inputTokens?: { total?: number }; outputTokens?: { total?: number } } | undefined
const tokensOf = (usage: Usage) => (usage?.inputTokens?.total ?? 0) + (usage?.outputTokens?.total ?? 0)

/** A failed count never fails the model call that made it. */
async function report(meter: ModelMeter, usage: Usage) {
  try {
    await meter.after(tokensOf(usage))
  } catch (error) {
    console.warn(`[MODELS] token count not saved: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export const meteringMiddleware: LanguageModelMiddleware = {
  async wrapGenerate({ doGenerate }) {
    const meter = current.getStore()
    await meter?.before()
    const result = await doGenerate()
    if (meter) await report(meter, result.usage)
    return result
  },
  async wrapStream({ doStream }) {
    const meter = current.getStore()
    await meter?.before()
    const result = await doStream()
    if (!meter) return result
    return {
      ...result,
      stream: result.stream.pipeThrough(
        new TransformStream({
          async transform(part, controller) {
            if (part.type === 'finish') await report(meter, part.usage)
            controller.enqueue(part)
          },
        }),
      ),
    }
  },
}

/** A model whose calls are metered when made inside `withModelMeter`. */
export function metered<M extends Parameters<typeof wrapLanguageModel>[0]['model']>(model: M) {
  return wrapLanguageModel({ model, middleware: meteringMiddleware })
}
