export type Person = { id: string; name: string; handle: string };
export type Link = { a: string; b: string; labels: string[] };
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
export function* shortestPaths(
  origin: string,
  destination: string,
  links: Link[],
): Generator<string[]> {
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
  if (!distance.has(origin)) return;
  function* visit(path: string[]): Generator<string[]> {
    const id = path[path.length - 1];
    if (id === destination) {
      yield [...path];
      return;
    }
    for (const next of adjacent.get(id) ?? []) {
      if (distance.get(next) !== distance.get(id)! - 1) continue;
      path.push(next);
      yield* visit(path);
      path.pop();
    }
  }
  yield* visit([origin]);
}
export function between(links: Link[], a: string, b: string) {
  return links.find(
    (e) => (e.a === a && e.b === b) || (e.a === b && e.b === a),
  );
}
