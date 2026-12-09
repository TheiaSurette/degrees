import { expect, test } from "@playwright/test";

test("selecting a person exposes named map actions", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
  await expect(
    page.getByRole("button", { name: "Center on Sam Ortiz" }),
  ).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Trace path to Sam Ortiz" }),
  ).toBeInViewport();
});

test("the relationship view includes links between neighbors", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "View relationships" }).click();
  const relationships = page.getByRole("list", {
    name: "Visible relationships",
  });
  await expect(relationships.getByRole("listitem")).toHaveCount(5);
  const choir = relationships
    .getByRole("listitem")
    .filter({ hasText: "choir friends" });
  await expect(choir).toContainText("Jules Rivera");
  await choir.getByRole("button", { name: "Imani Reed" }).click();
  await expect(
    page.getByRole("group", { name: "Selected profile" }),
  ).toContainText("Imani Reed");
  await choir.getByRole("button", { name: "Jules Rivera" }).press("Enter");
  await expect(
    page.getByRole("button", { name: "Center on Jules Rivera" }),
  ).toBeFocused();
});

test("the map offers zoom and fits again on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const map = page.getByRole("img", { name: /relationship map/i });
  const fit = page.getByRole("button", { name: "Fit map" });
  await expect(fit).toBeDisabled();
  const screenshot = await map.screenshot();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(fit).toBeEnabled();
  await expect
    .poll(async () => (await map.screenshot()).equals(screenshot))
    .toBe(false);
  await fit.click();
  await expect(fit).toBeDisabled();
  await expect(page.getByRole("button", { name: "Zoom out" })).toBeDisabled();
  await page.getByRole("button", { name: "View relationships" }).click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("tapping Jules on the mobile map keeps the actions in view", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "This checks the Pixel 7 touch layout.");
  await page.goto("/");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  const bounds = (await map.boundingBox())!;
  // Jules is the upper-right node in Maya's demo neighborhood.
  await page.touchscreen.tap(
    bounds.x + bounds.width * 0.82,
    bounds.y + bounds.height * 0.19,
  );
  const selection = page.getByRole("group", { name: "Selected profile" });
  await expect(selection).toContainText("Jules Rivera");
  await expect(
    selection.getByRole("button", { name: "Center on Jules Rivera" }),
  ).toBeInViewport();
  await expect(
    selection.getByRole("button", { name: "Trace path to Jules Rivera" }),
  ).toBeInViewport();
});

test("clearing unmatched search retains selection and returns focus", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
  await search.fill("nobody like this");
  await expect(
    page.getByRole("status", { name: "Search feedback" }),
  ).toHaveText("No people match your search.");
  await page.getByRole("button", { name: "Clear search" }).press("Enter");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(
    page.getByRole("group", { name: "Selected profile" }),
  ).toContainText("Sam Ortiz");
});

test("touch scrolling at fit and panning when zoomed remain separate", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "This checks touch gestures on the mobile map.");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  const client = await page.context().newCDPSession(page);
  const swipe = async (distance: number) => {
    const box = (await map.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let step = 1; step <= 6; step++) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + (distance * step) / 6 }],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
  };
  // Give the page scroll room even when fonts and padding fit at this height.
  await page.getByRole("button", { name: "View relationships" }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await swipe(-90);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Zoom in" }).click();
  const beforePan = await map.screenshot();
  const scrollBefore = await page.evaluate(() => scrollY);
  await swipe(74);
  await expect
    .poll(async () => (await map.screenshot()).equals(beforePan))
    .toBe(false);
  expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
  await page.getByRole("button", { name: "Fit map" }).click();
  await expect(page.getByRole("button", { name: "Zoom out" })).toBeDisabled();
});

test("forced colors still distinguish a selected profile", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  await page.getByRole("textbox", { name: "Find a person" }).fill("Jules");
  const row = page.getByRole("button", { name: /Jules Rivera @jules/ });
  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await expect(row).toHaveCSS("border-top-width", "2px");
  await expect(row).not.toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
});
