"use client";

import { useEffect, useState } from "react";

export type StreamStatus = "live" | "reconnecting";

/**
 * The latest value a server-sent-events URL sent, starting from `initial`.
 * EventSource reconnects by itself after a drop; `status` says when it is trying.
 */
export function useLiveStream<T>(url: string, initial: T): { value: T; status: StreamStatus } {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<StreamStatus>("live");
  useEffect(() => {
    const source = new EventSource(url);
    source.onmessage = (e) => {
      try {
        setValue(JSON.parse(e.data) as T);
        setStatus("live");
      } catch {
        // A cut-off message: the next one replaces it.
      }
    };
    source.onerror = () => setStatus("reconnecting");
    return () => source.close();
  }, [url]);
  return { value, status };
}
