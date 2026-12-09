export type LabelBox = { x1: number; x2: number; y1: number; y2: number };
type Offset = { x: number; y: number };
type Placement = { box: LabelBox; offset: Offset };

const gap = 3;

export function mapLabelPlacements(
  label: LabelBox,
  node: LabelBox,
): Placement[] {
  const width = label.x2 - label.x1;
  const height = label.y2 - label.y1;
  const middleY = (node.y1 + node.y2 - height) / 2;
  const centeredX = (node.x1 + node.x2 - width) / 2;
  return [
    { x: label.x1, y: label.y1 },
    { x: node.x2 + gap, y: middleY },
    { x: node.x1 - width - gap, y: middleY },
    { x: centeredX, y: node.y1 - height - gap },
  ].map(({ x, y }) => ({
    box: { x1: x, x2: x + width, y1: y, y2: y + height },
    offset: { x: x - label.x1, y: y - label.y1 },
  }));
}

export function placeMapLabels(
  candidates: { id: string; placements: Placement[] }[],
  reserved: { box: LabelBox; owner?: string }[],
  viewport: { width: number; height: number },
) {
  const placed = [...reserved];
  const visible = new Map<string, Offset>();
  for (const { id, placements } of candidates) {
    const next = placements.find(
      ({ box }) =>
        box.x1 >= 0 &&
        box.y1 >= 0 &&
        box.x2 <= viewport.width &&
        box.y2 <= viewport.height &&
        !placed.some(
          ({ box: other, owner }) =>
            owner !== id &&
            box.x1 < other.x2 + gap &&
            box.x2 > other.x1 - gap &&
            box.y1 < other.y2 + gap &&
            box.y2 > other.y1 - gap,
        ),
    );
    if (!next) continue;
    visible.set(id, next.offset);
    placed.push({ box: next.box });
  }
  return visible;
}
