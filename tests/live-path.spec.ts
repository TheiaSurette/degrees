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
  await page.getByRole("button", { name: "2 degrees of separation" }).click();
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

test("a member can create and explore separate accountless people with the same name", async ({
  page,
}) => {
  await page.goto(fixtureUrl.href);
  const addPerson = page.getByRole("button", { name: "Add a person" });
  const dialog = page.getByRole("dialog", { name: "Add a person" });
  const selection = page.getByRole("group", { name: "Selected profile" });
  const map = page.getByRole("img", { name: /relationship map/i });

  for (const relationship of ["Choir friends", ""]) {
    await addPerson.click();
    await expect(
      dialog.getByRole("textbox", { name: "Display name" }),
    ).toBeFocused();
    await dialog
      .getByRole("textbox", { name: "Display name" })
      .fill("Alex Morgan");
    if (relationship) {
      await dialog
        .getByRole("textbox", { name: "Relationship to you" })
        .fill(relationship);
    }
    await dialog.getByRole("button", { name: "Add person" }).click();
    await expect(dialog).toBeHidden();
    await expect(selection).toContainText("No account");
  }
  await expect(map).toHaveAccessibleName(/9 people.*Dashed nodes/);
  await expect(selection).toContainText("No account · 2 of 2");
  await expect(selection).toContainText("Added by Maya Chen");

  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.fill("@alex");
  await expect(
    page.getByRole("button", { name: "Alex Morgan @alex" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Alex Morgan No account/ }),
  ).toHaveCount(0);

  await search.fill("Alex Morgan");
  const first = page.getByRole("button", {
    name: "Alex Morgan No account · 1 of 2",
  });
  await expect(first.locator(".avatar")).toHaveCSS(
    "border-top-style",
    "dashed",
  );
  await first.click();
  await selection
    .getByRole("button", { name: "Trace path to Alex Morgan" })
    .click();
  await page.getByRole("button", { name: "1 degree of separation" }).click();
  await expect(
    page.getByRole("list", { name: "People on this path" }),
  ).toContainText("Choir friends");
  await expect(
    page.getByRole("list", { name: "People on this path" }),
  ).toContainText("Unconfirmed");

  await search.fill("Alex Morgan");
  await page
    .getByRole("button", { name: "Alex Morgan No account · 2 of 2" })
    .click();
  await selection
    .getByRole("button", { name: "Trace path to Alex Morgan" })
    .click();
  await expect(
    page.getByRole("heading", { name: "No connection yet" }),
  ).toBeVisible();
});

test("links an existing accountless person and requests approval from a member", async ({
  page,
}) => {
  await page.goto(fixtureUrl.href);
  await page.getByRole("button", { name: "Add a person" }).click();
  const create = page.getByRole("dialog", { name: "Add a person" });
  await create
    .getByRole("textbox", { name: "Display name" })
    .fill("Alex Morgan");
  await create.getByRole("button", { name: "Add person" }).click();
  const selection = page.getByRole("group", { name: "Selected profile" });
  await expect(selection).toContainText("No account");

  await selection.getByRole("button", { name: "Add relationship" }).click();
  const dialog = page.getByRole("dialog", { name: "Add relationship" });
  await expect(dialog).toContainText("No account");
  await dialog
    .getByRole("textbox", { name: "How you know each other" })
    .fill("Neighbors");
  await dialog.getByRole("button", { name: "Add relationship" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Relationship added to the graph.",
  );
  await dialog.getByRole("button", { name: "Done" }).click();
  await selection
    .getByRole("button", { name: "Trace path to Alex Morgan" })
    .click();
  await page.getByRole("button", { name: "1 degree of separation" }).click();
  await expect(
    page.getByRole("list", { name: "People on this path" }),
  ).toContainText("Neighbors");

  await page.getByRole("textbox", { name: "Find a person" }).fill("@alex");
  await page.getByRole("button", { name: "Alex Morgan @alex" }).click();
  await selection.getByRole("button", { name: "Add relationship" }).click();
  await expect(dialog).toContainText("They’ll review your request");
  await dialog
    .getByRole("textbox", { name: "How you know each other" })
    .fill("Neighbors");
  await dialog.getByRole("button", { name: "Send request" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Relationship request sent.",
  );
});

test("accepting a received request adds its label to the live graph", async ({
  page,
}) => {
  await page.goto(fixtureUrl.href);
  await page
    .getByRole("button", { name: "Relationship requests, 1 received" })
    .click();
  const inbox = page.getByRole("dialog", { name: "Relationship requests" });
  await expect(inbox.getByText("Work", { exact: true })).toBeVisible();
  await inbox
    .getByRole("button", { name: "Accept Volunteers from Sam Ortiz @sam" })
    .click();
  const status = inbox.getByRole("status");
  await expect(status).toHaveText("Relationship added to the graph.");
  await expect(status).toBeFocused();
  await expect(inbox.getByText("No received requests.")).toBeVisible();
  await inbox.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "View relationships" }).click();
  await expect(
    page.getByRole("list", { name: "Visible relationships" }),
  ).toContainText("Volunteers");
});

test("shows configured link types and keeps mixed descriptions on one hop", async ({
  page,
}) => {
  await page.goto(fixtureUrl.href);
  await page.getByRole("button", { name: "Add a person" }).click();
  const create = page.getByRole("dialog", { name: "Add a person" });
  await create
    .getByRole("textbox", { name: "Display name" })
    .fill("Taylor Morgan");
  await create
    .getByRole("textbox", { name: "Relationship to you" })
    .fill("Cousins");
  await create
    .getByRole("combobox", { name: "Relationship type" })
    .selectOption("family");
  await create.getByRole("button", { name: "Add person" }).click();

  const selection = page.getByRole("group", { name: "Selected profile" });
  await selection.getByRole("button", { name: "Add relationship" }).click();
  const dialog = page.getByRole("dialog", { name: "Add relationship" });
  await dialog
    .getByRole("textbox", { name: "How you know each other" })
    .fill("Colleagues");
  await dialog
    .getByRole("combobox", { name: "Relationship type" })
    .selectOption("work");
  await dialog.getByRole("button", { name: "Add relationship" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();

  await selection
    .getByRole("button", { name: "Trace path to Taylor Morgan" })
    .click();
  const steps = page.getByRole("button", { name: "1 degree of separation" });
  await steps.click();
  const path = page.getByRole("list", { name: "People on this path" });
  await expect(path.getByText("Family", { exact: true })).toBeVisible();
  await expect(path.getByText("Work", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "View relationships" }).click();
  await page.getByText("Link types", { exact: true }).click();
  const legend = page.locator(".relationship-type-legend");
  await expect(legend.getByText("Mixed types", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Visible relationships" })
      .getByRole("listitem"),
  ).toHaveCount(1);
});

test("the claim flow creates an email-bound link and sends only selected descriptions", async ({
  page,
}) => {
  const url = new URL(fixtureUrl);
  url.searchParams.set("claim", "");
  await page.goto(url.href);
  await page.getByRole("button", { name: "Create claim link" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Claim link for Alex Morgan",
  });
  await dialog
    .getByRole("textbox", { name: "Their email address" })
    .fill("alex@example.test");
  await dialog.getByRole("button", { name: "Create claim link" }).click();
  const link = dialog.getByRole("textbox", { name: "Claim link" });
  await expect(link).toBeFocused();
  await expect(link).toHaveValue(new RegExp("/\\?members#claim=a{64}$"));
  await dialog.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Review profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Claim Alex Morgan" }),
  ).toBeFocused();
  await page.getByRole("textbox", { name: "Your handle" }).fill("alex");
  await page.getByRole("checkbox", { name: /Maya Chen.*Classmates/ }).check();
  await expect(
    page.getByRole("checkbox", { name: /Jules Rivera/ }),
  ).not.toBeChecked();
  await page
    .getByRole("button", { name: "Claim profile", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText(
    '{"handle":"alex","confirmed":[{"link":"link-maya","label":"Classmates"}]}',
  );
});
