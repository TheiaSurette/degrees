import { expect, test, type Page } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";
import { demo } from "../src/lib/demo";
import type { Link } from "../src/lib/graph";

let server: ViteDevServer;
let fixtureUrl: URL;

test.beforeAll(async () => {
  server = await createServer({
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  fixtureUrl = new URL(
    "/tests/fixtures/live-explorer.html",
    server.resolvedUrls!.local[0],
  );
});

test.afterAll(async () => {
  await server?.close();
});

async function choosePathThroughAlex(page: Page) {
  await page.goto(fixtureUrl.href);
  await page.getByRole("textbox", { name: "Find a person" }).fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
  await page.getByRole("button", { name: "Trace path to Sam Ortiz" }).click();
  await expect(page.getByRole("status", { name: "Path feedback" })).toHaveText(
    "2 degrees of separation. Maya Chen → Jules Rivera → Sam Ortiz.",
  );
  await page.getByRole("button", { name: "Show another path" }).click();
  await expect(page.getByRole("status", { name: "Path feedback" })).toHaveText(
    "2 degrees of separation. Maya Chen → Alex Morgan → Sam Ortiz.",
  );
}

function updateGraph(page: Page, links: Link[]) {
  return page.evaluate((updated) => window.updateRelationships(updated), links);
}

test("a new direct relationship replaces the open two-degree path", async ({
  page,
}) => {
  await choosePathThroughAlex(page);
  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.focus();

  await updateGraph(page, [
    ...demo.links,
    { a: "maya", b: "sam", labels: ["friends"] },
  ]);
  await expect(
    page.getByRole("heading", { name: "1 degree of separation" }),
  ).toBeVisible();
  await expect(page.locator(".details")).toContainText("friends");
  await expect(page.getByText("1 visible link", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("status", { name: "Path feedback" }),
  ).toContainText("Showing a new shortest path");
  await expect(search).toBeFocused();
});

test("unrelated edits and label changes preserve the chosen path quietly", async ({
  page,
}) => {
  await choosePathThroughAlex(page);
  await page.getByRole("button", { name: "Zoom in" }).click();
  const fit = page.getByRole("button", { name: "Fit map" });
  await expect(fit).toBeEnabled();
  const details = page.locator(".details");
  const status = page.getByRole("status", { name: "Path feedback" });
  const announcement = await status.textContent();
  const withoutBookClub = demo.links.filter((link) => link.b !== "theo");
  await updateGraph(page, withoutBookClub);
  await expect(details).toContainText("Alex Morgan");
  await expect(status).toHaveText(announcement!);
  await expect(fit).toBeEnabled();

  const map = page.getByRole("img", { name: /Relationship map/ });
  const previousMap = await map.screenshot();
  await updateGraph(
    page,
    withoutBookClub.map((link) =>
      link.a === "alex" && link.b === "sam"
        ? { ...link, labels: ["neighbors"] }
        : link,
    ),
  );
  await expect(details).toContainText("neighbors");
  await expect(details).toContainText("Alex Morgan");
  await expect(
    page.getByRole("heading", { name: "2 degrees of separation" }),
  ).toBeVisible();
  await expect(status).toHaveText(announcement!);
  await expect(fit).toBeEnabled();
  await expect
    .poll(async () => (await map.screenshot()).equals(previousMap))
    .toBe(false);
  await page.getByRole("button", { name: "Show first path" }).click();
  await expect(details).toContainText("Jules Rivera");
});

test("a removed route falls back and later reconnects with the same endpoints", async ({
  page,
}) => {
  await choosePathThroughAlex(page);
  const alternate = page.getByRole("button", { name: "Show first path" });
  await alternate.focus();
  const withoutAlex = demo.links.filter(
    (link) => !(link.a === "alex" && link.b === "sam"),
  );
  await updateGraph(page, withoutAlex);
  await expect(page.locator(".details")).toContainText("Jules Rivera");
  await expect(
    page.getByRole("status", { name: "Path feedback" }),
  ).toContainText("Showing a new shortest path");
  const focused = page.getByRole("button", { name: "Show another path" });
  await expect(focused).toBeFocused();
  await expect(focused).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(page.locator(".details")).not.toContainText("Alex Morgan");

  await updateGraph(
    page,
    withoutAlex.filter((link) => link.b !== "sam"),
  );
  await expect(
    page.getByRole("heading", { name: "No connection yet" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Maya Chen → Sam Ortiz" }),
  ).toBeVisible();
  await expect(
    page.getByRole("status", { name: "Path feedback" }),
  ).toContainText("previous path is no longer available");
  await expect(focused).toBeFocused();

  await updateGraph(page, withoutAlex);
  await expect(
    page.getByRole("heading", { name: "2 degrees of separation" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Maya Chen → Sam Ortiz" }),
  ).toBeVisible();
  await expect(
    page.getByRole("status", { name: "Path feedback" }),
  ).toContainText("Connection restored");
  await expect(focused).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(focused).toHaveCount(0);
});

test("explicitly tracing an isolated destination announces the result", async ({
  page,
}) => {
  await page.goto(fixtureUrl.href);
  await page.getByRole("textbox", { name: "Find a person" }).fill("@robin");
  await page.getByRole("button", { name: /Robin Lee @robin/ }).click();
  await page.getByRole("button", { name: "Trace path to Robin Lee" }).click();
  await expect(page.getByRole("status", { name: "Path feedback" })).toHaveText(
    "No connection yet between Maya Chen and Robin Lee.",
  );
});

test("a live reroute recovers focus when a focused itinerary profile disappears", async ({
  page,
}) => {
  await choosePathThroughAlex(page);
  const alex = page
    .locator(".itinerary")
    .getByRole("button", { name: "Alex Morgan" });
  await alex.press("Enter");
  await expect(
    page.getByRole("button", { name: "Center on Alex Morgan" }),
  ).toBeFocused();
  await alex.focus();
  await page.evaluate(() => window.scrollTo(0, 40));
  const scrollBefore = await page.evaluate(() => scrollY);
  await updateGraph(
    page,
    demo.links.filter((link) => !(link.a === "alex" && link.b === "sam")),
  );
  await expect(
    page.getByRole("heading", { name: "Maya Chen → Sam Ortiz" }),
  ).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
});
