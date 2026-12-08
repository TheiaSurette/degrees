import { describe, it, expect } from "vitest";
import { demo } from "./demo";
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
