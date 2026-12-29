import type { BesideView } from '@prepwon/domain';

interface Hears {
  /** The questions, gap and numbers as they stand now. */
  value(beside: BesideView): void;
  /** Nothing arrives for the moment. It keeps trying. */
  lost(): void;
}

/** Follows one call's live view, the same one its web page shows, until the returned function is called. */
export function followCall(open: (signal: AbortSignal) => Promise<Response>, hears: Hears, againMs = 3_000): () => void {
  const over = new AbortController();
  const { signal } = over;

  async function read() {
    const res = await open(signal);
    if (!res.ok || !res.body) return;
    let rest = '';
    for await (const part of res.body.pipeThrough(new TextDecoderStream())) {
      if (signal.aborted) return;
      const events = (rest + part).split('\n\n');
      rest = events.pop()!;
      // Each message is the whole view, so only the newest counts.
      const newest = events.filter((e) => e.startsWith('data: ')).at(-1);
      if (!newest) continue;
      const { beside } = JSON.parse(newest.slice(6)) as { beside?: BesideView };
      if (beside) hears.value(beside);
    }
  }

  void (async () => {
    while (!signal.aborted) {
      await read().catch(() => {});
      if (signal.aborted) return;
      hears.lost();
      await new Promise((again) => setTimeout(again, againMs).unref());
    }
  })();
  return () => over.abort();
}
