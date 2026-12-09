import { UndirectedGraph } from "graphology";
import louvain from "graphology-communities-louvain";
import type { Link, Person } from "./graph";

/** A pair contributes one connection, regardless of how many labels it has. */
export function networkGroups(people: Person[], links: Link[]) {
  const graph = new UndirectedGraph({ allowSelfLoops: false });
  for (const { id } of people) graph.addNode(id);
  for (const { a, b } of links) {
    if (a !== b && graph.hasNode(a) && graph.hasNode(b)) {
      graph.mergeUndirectedEdge(a, b);
    }
  }
  return new Map(Object.entries(louvain(graph, { randomWalk: false })));
}
