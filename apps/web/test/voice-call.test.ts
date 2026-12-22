import { describe, expect, it } from "vitest";
import { micProblem } from "@/lib/voice-call";

const named = (name: string) => Object.assign(new Error("x"), { name });

describe("microphone problems", () => {
  it.each([
    ["NotAllowedError", "Your browser is blocking the microphone."],
    ["NotFoundError", "No microphone was found."],
    ["NotReadableError", "Another app is using your microphone."],
    ["TypeError", "The microphone did not start."],
  ])("says what to do about %s", (name, start) => {
    expect(micProblem(named(name))).toContain(start);
  });
});
