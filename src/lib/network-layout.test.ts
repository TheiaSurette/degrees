import { expect, it } from "vitest";
import { hopsFrom, relaxNetwork } from "./network-layout";

const links = [
  { a: "maya", b: "jules", labels: ["bandmates"] },
  { a: "jules", b: "sam", labels: ["studio mates"] },
];

it("pulls connected nodes closer while keeping the focus and isolated nodes in place", () => {
  const initial = new Map([
    ["maya", { x: 0, y: 0 }],
    ["jules", { x: 210, y: 0 }],
    ["sam", { x: 400, y: 20 }],
    ["robin", { x: -80, y: 180 }],
  ]);
  const result = relaxNetwork(initial, links, new Set(["maya"]));
  expect(result.get("maya")).toEqual(initial.get("maya"));
  expect(result.get("robin")).toEqual(initial.get("robin"));
  const length = (positions: ReadonlyMap<string, { x: number; y: number }>) =>
    links.reduce((sum, { a, b }) => {
      const from = positions.get(a)!;
      const to = positions.get(b)!;
      return sum + Math.hypot(from.x - to.x, from.y - to.y);
    }, 0);
  expect(length(result)).toBeLessThan(length(initial));
  expect(hopsFrom("maya", links).get("sam")).toBe(2);
  expect(hopsFrom("sam", links).get("sam")).toBe(0);
  expect(hopsFrom("maya", links).has("robin")).toBe(false);
});
