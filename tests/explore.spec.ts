import { test, expect } from "@playwright/test";
test("search, trace alternate routes, recenter and return home", async ({
  page,
}) => {
  await page.goto("/");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  const bounds = await map.boundingBox();
  const viewport = page.viewportSize()!;
  expect(bounds).toMatchObject({
    x: 0,
    y: 0,
    width: viewport.width,
    height: viewport.height,
  });
  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
  await page
    .getByRole("button", { name: "Trace path to Sam Ortiz" })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "2 degrees of separation" }),
  ).toBeVisible();
  const degrees = page.getByRole("button", { name: "2 degrees of separation" });
  await expect(degrees).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("list", { name: "People on this path" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Maya Chen → Sam Ortiz" }),
  ).toBeFocused();
  await degrees.press("Enter");
  const itinerary = page.getByRole("list", { name: "People on this path" });
  await expect(itinerary.getByRole("listitem")).toHaveText([
    "Maya Chenbandmates",
    "Jules Riverastudio mates",
    "Sam Ortiz",
  ]);
  await page.getByRole("button", { name: "Show another path" }).click();
  await expect(itinerary).toContainText("Alex Morgan");
  await degrees.press("Enter");
  await expect(itinerary).toHaveCount(0);
  await page
    .getByRole("button", { name: "Center on Sam Ortiz" })
    .press("Enter");
  await expect(page.getByRole("heading", { name: "Sam Ortiz" })).toBeFocused();
  await expect(
    page.getByRole("button", { name: "View relationships" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to me" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Maya Chen" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Back to me" })).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
