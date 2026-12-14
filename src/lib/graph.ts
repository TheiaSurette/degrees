export type Person = {
  id: string;
  name: string;
  handle?: string;
  avatarUrl?: string;
  createdBy?: string;
};
export const profileNameLimit = 80;
export const relationshipLabelLimit = 120;
export type Link = {
  a: string;
  b: string;
  labels: string[];
  labelTypes?: { label: string; typeId: string }[];
  unconfirmed?: boolean;
};
export type Graph = { people: Person[]; links: Link[]; viewer: string };
export function neighborhood(origin: string, links: Link[]) {
  const ids = new Set([origin]);
  for (const { a, b } of links) {
    if (a === origin) ids.add(b);
    if (b === origin) ids.add(a);
  }
  return ids;
}
// Distances from the destination let us enumerate only shortest routes, on demand.
function shortestPathTraversal(destination: string, links: Link[]) {
  const adjacent = new Map<string, Set<string>>();
  function connect(a: string, b: string) {
    if (!adjacent.has(a)) adjacent.set(a, new Set());
    adjacent.get(a)!.add(b);
  }
  for (const { a, b } of links) {
    connect(a, b);
    connect(b, a);
  }
  const queue = [destination],
    distance = new Map([[destination, 0]]);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    for (const next of adjacent.get(id) ?? []) {
      if (distance.has(next)) continue;
      distance.set(next, distance.get(id)! + 1);
      queue.push(next);
    }
  }
  function* paths(
    origin: string,
    after?: string[],
  ): Generator<string[], undefined> {
    if (!distance.has(origin)) return;
    let reachedPrevious = after === undefined;
    function* visit(path: string[]): Generator<string[], undefined> {
      const id = path[path.length - 1];
      if (id === destination) {
        if (reachedPrevious) yield [...path];
        reachedPrevious = true;
        return;
      }
      for (const next of adjacent.get(id) ?? []) {
        if (distance.get(next) !== distance.get(id)! - 1) continue;
        // Follow the selected path until it is reached, skipping earlier alternatives.
        if (!reachedPrevious && next !== after?.[path.length]) continue;
        path.push(next);
        yield* visit(path);
        path.pop();
      }
    }
    yield* visit([origin]);
  }
  return { adjacent, paths };
}

export function shortestPaths(
  origin: string,
  destination: string,
  links: Link[],
) {
  return shortestPathTraversal(destination, links).paths(origin);
}

export function resolveShortestPath(
  origin: string,
  destination: string,
  links: Link[],
  preferred: string[] = [],
) {
  const { adjacent, paths } = shortestPathTraversal(destination, links);
  const first = paths(origin).next().value;
  const preferredIsShortest =
    preferred[0] === origin &&
    preferred.at(-1) === destination &&
    preferred.length === first?.length &&
    preferred.slice(1).every((id, i) => adjacent.get(preferred[i])?.has(id));
  const path = preferredIsShortest ? preferred : first;
  const next = path ? paths(origin, path).next().value : undefined;
  const wraps = Boolean(first && path?.some((id, i) => id !== first[i]));
  return {
    path,
    alternative: next ?? (wraps ? first : undefined),
    wraps: !next && wraps,
  };
}

export function between(links: Link[], a: string, b: string) {
  return links.find(
    (e) => (e.a === a && e.b === b) || (e.a === b && e.b === a),
  );
}
