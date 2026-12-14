export type LabelBox = { x1: number; x2: number; y1: number; y2: number };
export type LabelAnchor =
  | "below"
  | "right"
  | "left"
  | "above"
  | "below-right"
  | "below-left"
  | "above-right"
  | "above-left";
type Placement = { box: LabelBox; anchor: LabelAnchor };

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
  { width, height }: { width: number; height: number },
  node: LabelBox,
): Placement[] {
  const centerX = (node.x1 + node.x2 - width) / 2;
  const centerY = (node.y1 + node.y2 - height) / 2;
  // Diagonals can use whitespace just beyond a crowded cluster edge.
  const right = node.x2 + 8;
  const left = node.x1 - width - 8;
  const above = node.y1 - height - 8;
  const below = node.y2 + 8;
  const points: [LabelAnchor, number, number][] = [
    ["below", centerX, below],
    ["right", right, centerY],
    ["left", left, centerY],
    ["above", centerX, above],
    ["below-right", right, below],
    ["below-left", left, below],
    ["above-right", right, above],
    ["above-left", left, above],
  ];
  return points.map(([anchor, x, y]) => ({
    anchor,
    box: { x1: x, x2: x + width, y1: y, y2: y + height },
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
  const ordered = [
    ...candidates.filter(({ id }) => anchors.has(id)),
    ...candidates.filter(({ id }) => !anchors.has(id)),
  ];
  for (const { id, placements } of ordered) {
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
