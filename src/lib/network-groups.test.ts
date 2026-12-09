import { expect, it } from "vitest";
import { largeDemo } from "./demo";
import { networkGroups } from "./network-groups";
import type { Link, Person } from "./graph";

it("finds separately connected groups with a bridge and preserves isolated profiles", () => {
  const people: Person[] = "abcdefg".split("").map((id) => ({ id, name: id }));
  const links: Link[] = [
    ["a", "b"],
    ["b", "c"],
    ["c", "a"],
    ["d", "e"],
    ["e", "f"],
    ["f", "d"],
    ["c", "d"],
    ["b", "a"],
  ].map(([a, b]) => ({ a, b, labels: ["friendship"] }));
  const groups = networkGroups(people, links);
  expect(groups.size).toBe(people.length);
  expect(groups.get("a")).toBe(groups.get("c"));
  expect(groups.get("d")).toBe(groups.get("f"));
  expect(
    new Set([groups.get("a"), groups.get("d"), groups.get("g")]).size,
  ).toBe(3);
  expect(new Set(networkGroups(people, []).values()).size).toBe(people.length);
});

it("finds stable groups from connectivity in the full demo", () => {
  const groups = networkGroups(largeDemo.people, largeDemo.links);
  expect(groups.size).toBe(247);
  expect(new Set(groups.values()).size).toBeGreaterThan(1);
  const internalLinks = largeDemo.links.filter(
    ({ a, b }) => groups.get(a) === groups.get(b),
  );
  expect(internalLinks.length / largeDemo.links.length).toBeGreaterThan(0.8);
  expect(networkGroups(largeDemo.people, largeDemo.links)).toEqual(groups);
});
