import { expect, it } from "vitest";
import {
  mapLabelPlacements,
  placeMapLabels,
  type LabelBox,
} from "./map-labels";

const box = (x1: number, y1: number, x2: number, y2: number): LabelBox => ({
  x1,
  y1,
  x2,
  y2,
});
const placement = (bounds: LabelBox) => ({
  box: bounds,
  offset: { x: 0, y: 0 },
});

it("keeps background names clear of focused labels, each other, and the viewport edge", () => {
  const candidates = [
    { id: "blocked-by-focus", placements: [placement(box(48, 8, 69, 20))] },
    { id: "fits", placements: [placement(box(10, 20, 46, 33))] },
    { id: "collides", placements: [placement(box(26, 30, 47, 44))] },
    { id: "touches", placements: [placement(box(47, 20, 60, 32))] },
    { id: "clipped", placements: [placement(box(90, 48, 112, 62))] },
    { id: "also-fits", placements: [placement(box(65, 48, 85, 62))] },
  ];
  const reserved = [
    { box: box(41, 2, 73, 17) },
    { box: box(24, 8, 32, 20), owner: "fits" },
  ];

  expect([
    ...placeMapLabels(candidates, reserved, { width: 100, height: 80 }).keys(),
  ]).toEqual(["fits", "also-fits"]);
});

it("tries another side when the usual label position is blocked", () => {
  const label = box(40, 55, 60, 65);
  const node = box(45, 42, 55, 52);
  const result = placeMapLabels(
    [{ id: "node", placements: mapLabelPlacements(label, node) }],
    [{ box: box(35, 56, 65, 67) }],
    { width: 100, height: 100 },
  );
  expect(result.get("node")).toEqual({ x: 18, y: -13 });
});
