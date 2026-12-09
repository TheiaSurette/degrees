import { expect, it } from "vitest";
import {
  mapLabelLeader,
  mapLabelPlacements,
  placeMapCallout,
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
  anchor: "below" as const,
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
  const node = box(45, 42, 55, 52);
  const result = placeMapLabels(
    [
      {
        id: "node",
        placements: mapLabelPlacements({ width: 20, height: 10 }, node),
      },
    ],
    [{ box: box(35, 56, 65, 67) }],
    { width: 100, height: 100 },
  );
  expect(result.get("node")).toMatchObject({
    anchor: "right",
    box: box(63, 42, 83, 52),
  });
});

it("keeps the chosen side through zoom and temporary collisions", () => {
  const viewport = { width: 200, height: 160 };
  const anchors = new Map();
  const candidates = (zoom: number) => [
    {
      id: "node",
      placements: mapLabelPlacements(
        { width: 20, height: 10 },
        box(45 * zoom, 42 * zoom, 55 * zoom, 52 * zoom),
      ),
    },
  ];
  const first = placeMapLabels(
    candidates(1),
    [{ box: box(35, 56, 65, 67) }],
    viewport,
    anchors,
  );
  const clipped = placeMapLabels(
    candidates(2),
    [],
    { width: 130, height: 160 },
    anchors,
  );
  const restored = placeMapLabels(candidates(2), [], viewport, anchors);
  expect(first.get("node")?.anchor).toBe("right");
  expect(clipped.has("node")).toBe(false);
  expect(restored.get("node")).toMatchObject({
    anchor: "right",
    box: box(118, 89, 138, 99),
  });
});

it("draws a short line between the node and label edges", () => {
  expect(mapLabelLeader(box(45, 42, 55, 52), box(65, 41, 85, 53))).toBe(
    "M55 47L65 47",
  );
});

it("chooses another side when a temporary name would cover a focused label", () => {
  expect(
    placeMapCallout(
      box(45, 42, 55, 52),
      { width: 30, height: 12 },
      { width: 120, height: 100 },
      [box(20, 22, 80, 34)],
    ),
  ).toEqual(box(35, 60, 65, 72));
});
