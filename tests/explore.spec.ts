import { test, expect } from "@playwright/test";
test("search, trace alternate routes, recenter and return home", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("canvas").first()).toBeVisible();
  const search = page.getByRole("textbox", { name: "Search people" });
  await search.fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
  await page.getByRole("button", { name: "Show path from Maya" }).click();
  await expect(
    page.getByRole("heading", { name: "2 degrees of separation" }),
  ).toBeVisible();
  await expect(page.locator(".details")).toContainText("Jules Rivera");
  await page.getByRole("button", { name: "Show another path" }).click();
  await expect(page.locator(".details")).toContainText("Alex Morgan");
  await page.getByRole("button", { name: "Center map here" }).click();
  await expect(page.locator(".map-heading h2")).toHaveText("Sam Ortiz");
  await expect(
    page.getByRole("heading", { name: "Direct connections" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to me" }).click();
  await expect(page.locator(".map-heading h2")).toHaveText("Maya Chen");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
