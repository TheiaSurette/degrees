import { describe, it, expect } from "vitest";
import { demo, largeDemo } from "./demo";
import { neighborhood, resolveShortestPath, shortestPaths } from "./graph";
describe("graph exploration", () => {
  it("finds both equally short routes through the diamond", () => {
    expect([...shortestPaths("maya", "sam", demo.links)]).toEqual([
      ["maya", "jules", "sam"],
      ["maya", "alex", "sam"],
    ]);
  });
  it("keeps an equally short choice, then moves to a current shortest path", () => {
    const throughAlex = ["maya", "alex", "sam"];
    const throughJules = ["maya", "jules", "sam"];
    expect(resolveShortestPath("maya", "sam", demo.links, throughAlex)).toEqual(
      {
        path: throughAlex,
        alternative: throughJules,
        wraps: true,
      },
    );
    const withoutAlex = demo.links.filter(
      (link) => !(link.a === "alex" && link.b === "sam"),
    );
    expect(
      resolveShortestPath("maya", "sam", withoutAlex, throughAlex),
    ).toEqual({
      path: throughJules,
      alternative: undefined,
      wraps: false,
    });
    const withShortcut = [
      ...demo.links,
      { a: "maya", b: "sam", labels: ["friends"] },
    ];
    expect(
      resolveShortestPath("maya", "sam", withShortcut, throughAlex),
    ).toEqual({
      path: ["maya", "sam"],
      alternative: undefined,
      wraps: false,
    });
  });
  it("handles isolated, identical and reversed endpoints", () => {
    expect([...shortestPaths("robin", "sam", demo.links)]).toEqual([]);
    expect([...shortestPaths("robin", "robin", demo.links)]).toEqual([
      ["robin"],
    ]);
    expect([...shortestPaths("sam", "alex", demo.links)]).toEqual([
      ["sam", "alex"],
    ]);
  });
  it("includes direct neighbors of the new origin", () => {
    expect(neighborhood("jules", demo.links)).toEqual(
      new Set(["jules", "maya", "imani", "sam"]),
    );
  });
});

it("keeps every fictional profile separate and gives the large demo typed paths", () => {
  const people = new Set(largeDemo.people.map(({ id }) => id));
  const handles = largeDemo.people.flatMap(({ handle }) =>
    handle ? [handle] : [],
  );
  expect(largeDemo.people).toHaveLength(247);
  expect(people.size).toBe(247);
  expect(handles).toHaveLength(187);
  expect(new Set(handles).size).toBe(handles.length);
  expect(
    largeDemo.people.filter(
      ({ name, handle }) => name === "Jamie Bell" && handle === undefined,
    ),
  ).toHaveLength(2);

  const pairs = new Set(
    largeDemo.links.map(({ a, b }) => [a, b].sort().join(":")),
  );
  expect(largeDemo.links).toHaveLength(383);
  expect(pairs.size).toBe(383);
  expect(
    largeDemo.links.every(
      ({ a, b }) => a !== b && people.has(a) && people.has(b),
    ),
  ).toBe(true);
  expect(
    new Set(
      largeDemo.links.flatMap(
        ({ labelTypes }) => labelTypes?.map(({ typeId }) => typeId) ?? [],
      ),
    ),
  ).toEqual(new Set(["family", "friendship", "work"]));
  expect(
    resolveShortestPath(largeDemo.viewer, "demo-7-10", largeDemo.links).path,
  ).toHaveLength(6);
});
