import type { PriceLine } from "@prepwon/domain";
import { expect, test } from "vitest";
import { columnsFor, totalBeside, waysBeside } from "../src/lib/plan-layout";

const SHORT = "Yours works.";
const LONG = "a".repeat(300);
const service = (does: string, trial = false): PriceLine => ({ serviceId: "s", name: "Online Booking", price: 1500, does, ...(trial && { trial: { price: 500, days: 14, works: "It books three visits", after: "Keep it" } }) }) as PriceLine;

test("texts of about one length stand in one row", () => {
  expect(columnsFor([SHORT, SHORT])).toBe(2);
  expect(columnsFor([LONG, LONG, LONG])).toBe(3);
  expect(columnsFor([SHORT, SHORT, SHORT, SHORT])).toBe(4);
});

test("one text, or a long one beside short ones, gets a row of its own", () => {
  expect(columnsFor([SHORT])).toBe(1);
  expect(columnsFor([LONG, SHORT])).toBe(1);
  expect(columnsFor([LONG, SHORT, SHORT])).toBe(1);
});

test("four texts too uneven for one row stand two by two", () => {
  expect(columnsFor(["a".repeat(120), SHORT, SHORT, SHORT])).toBe(2);
});

test("the total stands beside a short list and under a long one", () => {
  expect(totalBeside([service(SHORT)], null)).toBe(true);
  expect(totalBeside(Array.from({ length: 8 }, () => service(SHORT)), null)).toBe(false);
  expect(totalBeside([service(LONG)], LONG.repeat(5))).toBe(false);
});

test("two ways stand side by side only when they hold about as much", () => {
  expect(waysBeside([service(SHORT)], [service(SHORT)])).toBe(true);
  expect(waysBeside([service(SHORT)], [service(SHORT), service(SHORT)])).toBe(false);
  expect(waysBeside([service(SHORT, true)], [service(SHORT)])).toBe(false);
});
