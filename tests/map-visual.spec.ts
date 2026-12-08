import { expect, test, type Page } from "@playwright/test";

test.skip(
  process.env.DEGREES_MAP_VISUAL_TESTS !== "1",
  "Map baselines use the pinned Linux Chromium environment.",
);

async function openMap(page: Page) {
  await page.goto("/");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return map;
}

async function selectSam(page: Page) {
  await page.getByRole("textbox", { name: "Search people" }).fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
}

test("Maya's neighborhood keeps the neighbor link clear of the origin", async ({
  page,
}) => {
  const map = await openMap(page);
  await expect(map).toHaveScreenshot("maya-neighborhood.png");
});

test("the path through Jules shows both relationship labels", async ({
  page,
}) => {
  const map = await openMap(page);
  await selectSam(page);
  await page.getByRole("button", { name: "Show path from Maya" }).click();
  await expect(
    page.getByRole("heading", { name: "2 degrees of separation" }),
  ).toBeVisible();
  await expect(page.locator(".details")).toContainText("Jules Rivera");
  await expect(map).toHaveScreenshot("maya-jules-sam.png");
});

test("centering on Sam shows his neighborhood", async ({ page }) => {
  const map = await openMap(page);
  await selectSam(page);
  await page.getByRole("button", { name: "Show path from Maya" }).click();
  await page.getByRole("button", { name: "Center map here" }).click();
  await expect(
    page.getByRole("heading", { name: "Direct connections" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sam Ortiz" })).toBeVisible();
  await expect(map).toHaveScreenshot("sam-neighborhood.png");
});
