import { expect, test, type Locator, type Page } from "@playwright/test";

test.skip(
  process.env.DEGREES_MAP_VISUAL_TESTS !== "1",
  "Map baselines use the pinned Linux Chromium environment.",
);

async function openMap(page: Page) {
  await page.goto("/?demo=small");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  return map;
}

async function expectRenderedMap(map: Locator, name: string) {
  await map.page().mouse.move(0, 0);
  await expect(map).not.toHaveAttribute("data-map-moving");
  await map.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  });
  await expect(map).toHaveScreenshot(name);
}

async function selectSam(page: Page) {
  await page.getByRole("textbox", { name: "Find a person" }).fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
}

test("Maya's neighborhood labels only her direct relationships", async ({
  page,
}) => {
  const map = await openMap(page);
  await expectRenderedMap(map, "maya-neighborhood.png");
});

test("the path through Jules labels the chain and keeps the whole graph visible", async ({
  page,
}) => {
  const map = await openMap(page);
  await selectSam(page);
  await page.getByRole("button", { name: "Trace path to Sam Ortiz" }).click();
  await expect(
    page.getByRole("heading", { name: "2 degrees of separation" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "2 degrees of separation" }).click();
  await expect(
    page.getByRole("list", { name: "People on this path" }),
  ).toContainText("Jules Rivera");
  await page
    .getByRole("list", { name: "People on this path" })
    .locator("img")
    .evaluateAll((images) =>
      Promise.all(images.map((image) => (image as HTMLImageElement).decode())),
    );
  await expectRenderedMap(map, "maya-jules-sam.png");
});

test("centering on Sam shows his neighborhood", async ({ page }) => {
  const map = await openMap(page);
  await selectSam(page);
  await page.getByRole("button", { name: "Trace path to Sam Ortiz" }).click();
  await page.getByRole("button", { name: "Center on Sam Ortiz" }).click();
  await expect(
    page.getByRole("button", { name: "View relationships" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sam Ortiz" })).toBeVisible();
  await expectRenderedMap(map, "sam-neighborhood.png");
});
