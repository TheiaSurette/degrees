import { expect, it } from "vitest";
import { springProgress } from "./map-motion";

it("overshoots slightly before settling exactly at the target", () => {
  expect(springProgress(0)).toBe(0);
  expect(springProgress(0.25)).toBeGreaterThan(0.25);
  const peak = springProgress(0.7);
  expect(peak).toBeGreaterThan(1.02);
  expect(peak).toBeLessThan(1.06);
  expect(springProgress(0.9)).toBeLessThan(peak);
  expect(springProgress(1)).toBe(1);
});
