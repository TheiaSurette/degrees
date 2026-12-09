import { expect, it } from "vitest";
import {
  clearNodesFromLabels,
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
  offset: { x: 0, y: 0 },
  anchor: "default" as const,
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
    [{ id: "node", placements: mapLabelPlacements(label, node, 1) }],
    [{ box: box(35, 56, 65, 67) }],
    { width: 100, height: 100 },
  );
  expect(result.get("node")).toMatchObject({
    anchor: "right",
    offset: { x: 25, y: -13 },
  });
});

it("keeps the chosen side through zoom and temporary collisions", () => {
  const viewport = { width: 200, height: 160 };
  const anchors = new Map();
  const candidates = (zoom: number) => [
    {
      id: "node",
      placements: mapLabelPlacements(
        box(40 * zoom, 55 * zoom, 60 * zoom, 65 * zoom),
        box(45 * zoom, 42 * zoom, 55 * zoom, 52 * zoom),
        zoom,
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
    { width: 150, height: 160 },
    anchors,
  );
  const restored = placeMapLabels(candidates(2), [], viewport, anchors);
  expect(first.get("node")?.anchor).toBe("right");
  expect(clipped.has("node")).toBe(false);
  expect(restored.get("node")).toMatchObject({
    anchor: "right",
    offset: { x: 50, y: -26 },
  });
});

it("draws a short line between the node and label edges", () => {
  expect(mapLabelLeader(box(45, 42, 55, 52), box(65, 41, 85, 53))).toBe(
    "M55 47L65 47",
  );
});

it("moves a background node off a focused name without moving clear nodes", () => {
  const moves = clearNodesFromLabels(
    [
      { id: "over-name", box: box(43, 40, 57, 54) },
      { id: "clear", box: box(65, 10, 80, 25) },
    ],
    [box(10, 40, 90, 55)],
    [box(41, 57, 59, 80)],
  );
  expect([...moves]).toEqual([["over-name", { x: 0, y: -18 }]]);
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
