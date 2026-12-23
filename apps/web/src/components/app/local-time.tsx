"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * A date and time in the reader's own time zone. The server renders the UTC
 * time, and the browser swaps in the local one, so the page never shows a
 * mismatched zone.
 */
export function LocalTime({ iso, withDate = true, weekday = true }: { iso: string; withDate?: boolean; weekday?: boolean }) {
  const options: Intl.DateTimeFormatOptions = withDate
    ? { ...(weekday && { weekday: "short" }), month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
    : { hour: "numeric", minute: "2-digit" };
  const text = useSyncExternalStore(
    subscribe,
    () => new Intl.DateTimeFormat(undefined, options).format(new Date(iso)),
    () => `${new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(iso))} UTC`,
  );
  return <time dateTime={iso}>{text}</time>;
}
