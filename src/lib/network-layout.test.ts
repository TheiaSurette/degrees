import { expect, it } from "vitest";
import {
  hopsFrom,
  minimumNodeGap,
  relaxNetwork,
  separateMapNodes,
} from "./network-layout";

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

it("keeps crowded and differently sized node shapes separated from each other and focused labels", () => {
  const fixed = { x1: -20, y1: -20, x2: 20, y2: 20 };
  const label = { x1: -26, y1: 24, x2: 26, y2: 42 };
  const background = Array.from({ length: 32 }, (_, id) => ({
    id: String(id),
    box: { x1: -8, y1: -8, x2: 8, y2: 8 },
  }));
  const moves = separateMapNodes(background, [fixed], [label]);
  const placed = [fixed];
  for (const { id, box } of background) {
    const { x, y } = moves.get(id)!;
    const result = {
      x1: box.x1 + x,
      x2: box.x2 + x,
      y1: box.y1 + y,
      y2: box.y2 + y,
    };
    for (const other of placed) {
      expect(
        Math.max(
          other.x1 - result.x2,
          result.x1 - other.x2,
          other.y1 - result.y2,
          result.y1 - other.y2,
        ),
      ).toBeGreaterThanOrEqual(minimumNodeGap);
    }
    expect(
      Math.max(
        label.x1 - result.x2,
        result.x1 - label.x2,
        label.y1 - result.y2,
        result.y1 - label.y2,
      ),
    ).toBeGreaterThanOrEqual(4);
    placed.push(result);
  }
});
