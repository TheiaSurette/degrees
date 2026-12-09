export type LabelBox = { x1: number; x2: number; y1: number; y2: number };
type Offset = { x: number; y: number };
export type LabelAnchor = "default" | "right" | "left" | "above";
type Placement = { box: LabelBox; offset: Offset; anchor: LabelAnchor };

const gap = 3;

function intersects(a: LabelBox, b: LabelBox) {
  return (
    a.x1 < b.x2 + gap &&
    a.x2 > b.x1 - gap &&
    a.y1 < b.y2 + gap &&
    a.y2 > b.y1 - gap
  );
}

export function mapLabelPlacements(
  label: LabelBox,
  node: LabelBox,
  zoom: number,
): Placement[] {
  const width = label.x2 - label.x1;
  const height = label.y2 - label.y1;
  const middleY = (node.y1 + node.y2 - height) / 2;
  const centeredX = (node.x1 + node.x2 - width) / 2;
  const leaderGap = 10 * zoom;
  const points: { x: number; y: number; anchor: LabelAnchor }[] = [
    { x: label.x1, y: label.y1, anchor: "default" },
    { x: node.x2 + leaderGap, y: middleY, anchor: "right" },
    { x: node.x1 - width - leaderGap, y: middleY, anchor: "left" },
    { x: centeredX, y: node.y1 - height - leaderGap, anchor: "above" },
  ];
  return points.map(({ x, y, anchor }) => ({
    anchor,
    box: { x1: x, x2: x + width, y1: y, y2: y + height },
    offset: { x: x - label.x1, y: y - label.y1 },
  }));
}

export function placeMapLabels(
  candidates: { id: string; placements: Placement[] }[],
  reserved: { box: LabelBox; owner?: string }[],
  viewport: { width: number; height: number },
  anchors = new Map<string, LabelAnchor>(),
) {
  const placed = [...reserved];
  const visible = new Map<string, Placement>();
  for (const { id, placements } of candidates) {
    const anchor = anchors.get(id);
    const next = placements.find(
      ({ box, anchor: candidate }) =>
        (anchor === undefined || anchor === candidate) &&
        box.x1 >= 0 &&
        box.y1 >= 0 &&
        box.x2 <= viewport.width &&
        box.y2 <= viewport.height &&
        !placed.some(
          ({ box: other, owner }) => owner !== id && intersects(box, other),
        ),
    );
    if (!next) continue;
    anchors.set(id, next.anchor);
    visible.set(id, next);
    placed.push({ box: next.box });
  }
  return visible;
}

export function clearNodesFromLabels(
  context: { id: string; box: LabelBox }[],
  labels: LabelBox[],
  focusedBodies: LabelBox[],
) {
  const taken = new Map(context.map(({ id, box }) => [id, box]));
  const moves = new Map<string, Offset>();
  const protectedBoxes = [...labels, ...focusedBodies];
  const clearance = gap + 1;
  for (const { id, box } of context) {
    const blocking = labels.filter((label) => intersects(box, label));
    if (!blocking.length) continue;

    const xOffsets = [
      0,
      ...blocking.flatMap((label) => [
        label.x1 - box.x2 - clearance,
        label.x2 - box.x1 + clearance,
      ]),
    ];
    const yOffsets = [
      0,
      ...blocking.flatMap((label) => [
        label.y1 - box.y2 - clearance,
        label.y2 - box.y1 + clearance,
      ]),
    ];
    let best: { box: LabelBox; offset: Offset; score: number } | undefined;
    for (const x of xOffsets) {
      for (const y of yOffsets) {
        const candidate = {
          x1: box.x1 + x,
          x2: box.x2 + x,
          y1: box.y1 + y,
          y2: box.y2 + y,
        };
        if (protectedBoxes.some((other) => intersects(candidate, other)))
          continue;
        let score = Math.hypot(x, y);
        for (const [otherId, other] of taken) {
          if (otherId !== id && intersects(candidate, other)) score += 18;
        }
        if (!best || score < best.score)
          best = { box: candidate, offset: { x, y }, score };
      }
    }
    if (best) {
      taken.set(id, best.box);
      moves.set(id, best.offset);
    }
  }
  return moves;
}

export function placeMapCallout(
  node: LabelBox,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  reserved: LabelBox[],
) {
  const inset = 6;
  const leaderGap = 8;
  const { width, height } = size;
  const x = (node.x1 + node.x2 - width) / 2;
  const y = (node.y1 + node.y2 - height) / 2;
  const inside = (value: number, max: number) =>
    Math.max(inset, Math.min(value, max - inset));
  const centerX = inside(x, viewport.width - width);
  const centerY = inside(y, viewport.height - height);
  const candidates = [
    { x: centerX, y: node.y1 - leaderGap - height },
    { x: centerX, y: node.y2 + leaderGap },
    { x: node.x2 + leaderGap, y: centerY },
    { x: node.x1 - leaderGap - width, y: centerY },
  ].map(({ x, y }) => ({ x1: x, y1: y, x2: x + width, y2: y + height }));
  const fits = candidates.filter(
    (box) =>
      box.x1 >= inset &&
      box.y1 >= inset &&
      box.x2 <= viewport.width - inset &&
      box.y2 <= viewport.height - inset,
  );
  return (
    fits.find((box) => !reserved.some((other) => intersects(box, other))) ??
    fits[0]
  );
}

export function mapLabelLeader(node: LabelBox, label: LabelBox) {
  function attachment(from: LabelBox, to: LabelBox) {
    const x = (from.x1 + from.x2) / 2;
    const y = (from.y1 + from.y2) / 2;
    const dx = (to.x1 + to.x2) / 2 - x;
    const dy = (to.y1 + to.y2) / 2 - y;
    const ratio = Math.min(
      (from.x2 - from.x1) / (2 * Math.abs(dx)),
      (from.y2 - from.y1) / (2 * Math.abs(dy)),
      1,
    );
    return `${x + ratio * dx} ${y + ratio * dy}`;
  }

  return `M${attachment(node, label)}L${attachment(label, node)}`;
}
