import { UndirectedGraph } from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import type { Link } from "./graph";
import type { LabelBox } from "./map-labels";

type Position = { x: number; y: number };

export function relaxNetwork(
  positions: ReadonlyMap<string, Position>,
  links: Link[],
  focus: ReadonlySet<string>,
) {
  const graph = new UndirectedGraph({ allowSelfLoops: false });
  for (const [id, position] of positions) {
    graph.addNode(id, {
      ...position,
      size: focus.has(id) ? 21 : 10,
      fixed: focus.has(id),
    });
  }
  for (const { a, b } of links) {
    if (a !== b && graph.hasNode(a) && graph.hasNode(b))
      graph.mergeUndirectedEdge(a, b);
  }
  if (graph.size === 0) return positions;

  graph.forEachNode((id) => {
    if (graph.degree(id) === 0) graph.setNodeAttribute(id, "fixed", true);
  });
  const relaxed = forceAtlas2(graph, {
    iterations: 48,
    settings: {
      adjustSizes: true,
      barnesHutOptimize: true,
      scalingRatio: 20,
      gravity: 0.08,
      slowDown: 5,
    },
  });

  return new Map(
    [...positions].map(([id, original]) => {
      const next = relaxed[id];
      if (
        focus.has(id) ||
        !next ||
        !Number.isFinite(next.x) ||
        !Number.isFinite(next.y)
      ) {
        return [id, original];
      }
      // Retain part of the cluster spacing while shortening links.
      const pull = 0.72;
      return [
        id,
        {
          x: original.x + (next.x - original.x) * pull,
          y: original.y + (next.y - original.y) * pull,
        },
      ];
    }),
  );
}

export function hopsFrom(origin: string, links: Link[]) {
  const neighbors = new Map<string, string[]>();
  for (const { a, b } of links) {
    const from = neighbors.get(a) ?? [];
    from.push(b);
    neighbors.set(a, from);
    const to = neighbors.get(b) ?? [];
    to.push(a);
    neighbors.set(b, to);
  }
  const distances = new Map([[origin, 0]]);
  const queue = [origin];
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    const distance = distances.get(current)!;
    for (const next of neighbors.get(current) ?? []) {
      if (distances.has(next)) continue;
      distances.set(next, distance + 1);
      queue.push(next);
    }
  }
  return distances;
}

export const minimumNodeGap = 7;

export function separateMapNodes(
  nodes: { id: string; box: LabelBox }[],
  fixed: LabelBox[],
  labels: LabelBox[] = [],
) {
  const occupied = [...fixed];
  const moves = new Map<string, Position>();
  function hits(box: LabelBox, boxes: LabelBox[], gap: number) {
    return boxes.some(
      (other) =>
        box.x1 < other.x2 + gap &&
        box.x2 > other.x1 - gap &&
        box.y1 < other.y2 + gap &&
        box.y2 > other.y1 - gap,
    );
  }
  for (const { id, box } of nodes) {
    function fits(candidate: LabelBox) {
      return (
        !hits(candidate, occupied, minimumNodeGap) &&
        !hits(candidate, labels, 4)
      );
    }
    if (fits(box)) {
      occupied.push(box);
      continue;
    }
    // Search outward from the preferred position so the force layout still
    // determines the shape of each cluster.
    let found = false;
    for (let distance = minimumNodeGap; !found; distance += minimumNodeGap) {
      const count = Math.max(
        8,
        Math.ceil((2 * Math.PI * distance) / minimumNodeGap),
      );
      for (let index = 0; index < count; index++) {
        const angle = (index * 2 * Math.PI) / count;
        const x = Math.cos(angle) * distance;
        const y = Math.sin(angle) * distance;
        const candidate = {
          x1: box.x1 + x,
          x2: box.x2 + x,
          y1: box.y1 + y,
          y2: box.y2 + y,
        };
        if (!fits(candidate)) continue;
        occupied.push(candidate);
        moves.set(id, { x, y });
        found = true;
        break;
      }
    }
  }
  return moves;
}
