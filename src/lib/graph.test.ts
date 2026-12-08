import { describe, it, expect } from "vitest";
import { demo } from "./demo";
import { neighborhood, shortestPaths } from "./graph";
describe("graph exploration", () => {
  it("finds both equally short routes through the diamond", () => {
    expect([...shortestPaths("maya", "sam", demo.links)]).toEqual([
      ["maya", "jules", "sam"],
      ["maya", "alex", "sam"],
    ]);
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
