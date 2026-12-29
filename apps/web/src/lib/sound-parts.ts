import type { Sound } from "@/components/app/call-player";

/** A call's recordings in order, with the second of the call each begins at. Empty when there is nothing to play. */
export const soundParts = (sound: Sound): { url: string; from: number }[] => (sound.state === "ready" ? (sound.parts ?? [{ url: sound.url, from: sound.offset }]) : []);

/** Which recording holds a moment of the call, and how far into that recording it is. */
export function partAt(parts: { from: number }[], seconds: number): { part: number; at: number } {
  const part = Math.max(0, parts.findLastIndex((p) => p.from <= seconds));
  return { part, at: Math.max(0, seconds - (parts[part]?.from ?? 0)) };
}
