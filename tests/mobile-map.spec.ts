import { expect, test } from "@playwright/test";

test("selecting a person exposes named map actions", async ({ page }) => {
  await page.goto("/?demo=small");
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

test("the relationship card follows the labels in the current view", async ({
  page,
}) => {
  await page.goto("/?demo=small");
  await page.getByRole("button", { name: "View relationships" }).click();
  const relationships = page.getByRole("list", {
    name: "Visible relationships",
  });
  const labels = relationships.locator(".relationship-label");
  await expect(labels).toHaveText([
    "bandmates",
    "former coworkers",
    "neighbors",
    "book club",
  ]);
  const bandmates = relationships
    .getByRole("listitem")
    .filter({ hasText: "bandmates" });
  const jules = bandmates.getByRole("button", { name: "Jules Rivera" });
  await expect(jules.locator("img")).toBeVisible();
  await expect(jules).toHaveCSS("text-decoration-line", "none");
  const imani = relationships.getByRole("button", { name: "Imani Reed" });
  await expect(imani.locator(".avatar")).toHaveText("IR");
  await imani.click();
  await expect(
    page.getByRole("group", { name: "Selected profile" }),
  ).toContainText("Imani Reed");
  await jules.press("Enter");
  const center = page.getByRole("button", { name: "Center on Jules Rivera" });
  await expect(center).toBeFocused();
  await center.click();
  await expect(labels).toHaveText([
    "bandmates",
    "choir friends",
    "studio mates",
  ]);

  await page.getByRole("button", { name: "Back to me" }).click();
  await page.getByRole("textbox", { name: "Find a person" }).fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
  await page.getByRole("button", { name: "Trace path to Sam Ortiz" }).click();
  await page.getByRole("button", { name: "View relationships" }).click();
  await expect(labels).toHaveText(["bandmates", "studio mates"]);
  await page.getByRole("button", { name: "Show another path" }).click();
  await expect(labels).toHaveText(["former coworkers", "cycling club"]);

  await page.getByRole("textbox", { name: "Find a person" }).fill("@robin");
  await page.getByRole("button", { name: /Robin Lee @robin/ }).click();
  await page.getByRole("button", { name: "Center on Robin Lee" }).click();
  await expect(page.getByText("No visible relationships yet.")).toBeVisible();
  await expect(relationships).toHaveCount(0);
});

test("the map offers zoom and fits again on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?demo=small");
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

test("tapping Jules and then empty map space preserves the camera", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "This checks the Pixel 7 touch layout.");
  await page.goto("/?demo=small");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  const bounds = (await map.boundingBox())!;
  // Changing the fit area's height triggers a camera refit on mobile.
  const layoutGuide = page.locator(".map-layout-guide");
  const fittedHeight = await layoutGuide.evaluate(
    (guide) => getComputedStyle(guide).height,
  );
  // Jules is the upper-right node in Maya's demo neighborhood.
  await page.touchscreen.tap(
    bounds.x + bounds.width * 0.83,
    bounds.y + bounds.height * 0.37,
  );
  const selection = page.getByRole("group", { name: "Selected profile" });
  await expect(selection).toContainText("Jules Rivera");
  await expect(
    selection.getByRole("button", { name: "Center on Jules Rivera" }),
  ).toBeInViewport();
  await expect(
    selection.getByRole("button", { name: "Trace path to Jules Rivera" }),
  ).toBeInViewport();
  await expect(layoutGuide).toHaveCSS("height", fittedHeight);
  await page.touchscreen.tap(
    bounds.x + bounds.width * 0.06,
    bounds.y + bounds.height * 0.48,
  );
  await expect(selection).toHaveCount(0);
  await expect(layoutGuide).toHaveCSS("height", fittedHeight);
});

test("clearing unmatched search retains selection and returns focus", async ({
  page,
}) => {
  await page.goto("/?demo=small");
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

test("the map pans from fit and supports pinch zoom", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "This checks direct touch gestures.");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?demo=small");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  const fit = page.getByRole("button", { name: "Fit map" });
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  const client = await page.context().newCDPSession(page);
  await expect(fit).toBeDisabled();

  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 115, y: 305 }],
  });
  for (let step = 1; step <= 6; step++) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: 115 + step * 9, y: 305 }],
    });
  }
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });

  await expect(fit).toBeEnabled();
  await expect(zoomOut).toBeDisabled();
  await expect(
    page.getByRole("group", { name: "Selected profile" }),
  ).toHaveCount(0);
  await fit.tap();
  await expect(fit).toBeDisabled();

  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: 134, y: 315, id: 1 },
      { x: 186, y: 315, id: 2 },
    ],
  });
  for (let step = 1; step <= 6; step++) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        { x: 134 - step * 5, y: 315, id: 1 },
        { x: 186 + step * 5, y: 315, id: 2 },
      ],
    });
  }
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });

  await expect(zoomOut).toBeEnabled();
  await expect(fit).toBeEnabled();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await fit.tap();
  await expect(fit).toBeDisabled();
  await expect(zoomOut).toBeDisabled();
});

test("dragging and wheel zoom work from the fitted desktop view", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "This checks direct mouse gestures.");
  await page.goto("/?demo=small");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  const fit = page.getByRole("button", { name: "Fit map" });
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  await expect(fit).toBeDisabled();
  await page.mouse.move(410, 352);
  await page.mouse.down();
  await page.mouse.move(490, 390, { steps: 8 });
  await page.mouse.up();
  await expect(fit).toBeEnabled();
  await expect(zoomOut).toBeDisabled();
  await expect(
    page.getByRole("group", { name: "Selected profile" }),
  ).toHaveCount(0);
  await fit.click();
  await expect(fit).toBeDisabled();

  await page.mouse.move(470, 350);
  await page.mouse.wheel(0, -210);
  await expect(zoomOut).toBeEnabled();
  await expect(fit).toBeEnabled();

  await page.getByRole("textbox", { name: "Find a person" }).fill("@jules");
  await page.getByRole("button", { name: /Jules Rivera @jules/ }).click();
  const selection = page.getByRole("group", { name: "Selected profile" });
  await expect(selection).toBeVisible();
  const bounds = (await map.boundingBox())!;
  await page.mouse.click(bounds.x + 25, bounds.y + bounds.height / 2);
  await expect(selection).toHaveCount(0);
  await expect(zoomOut).toBeEnabled();
  await expect(fit).toBeEnabled();

  await fit.click();
  await expect(fit).toBeDisabled();
  await expect(zoomOut).toBeDisabled();
});

test("forced colors still distinguish a selected profile", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/?demo=small");
  await page.getByRole("textbox", { name: "Find a person" }).fill("Jules");
  const row = page.getByRole("button", { name: /Jules Rivera @jules/ });
  await row.click();
  await page.getByRole("button", { name: "Browse people" }).click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await expect(row).toHaveCSS("border-top-width", "2px");
  await expect(row).not.toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
});
