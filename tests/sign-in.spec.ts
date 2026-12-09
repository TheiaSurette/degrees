import { expect, test } from "@playwright/test";

test("a successful code request announces delivery and focuses the code field", async ({
  page,
}) => {
  await page.route("**/api/auth/email-otp/send-verification-otp", (route) =>
    route.fulfill({ json: { success: true } }),
  );
  await page.goto("/");
  await page.getByRole("link", { name: "Member sign-in" }).click();
  await expect(
    page.getByText("You need an invitation to join this community."),
  ).toBeVisible();

  const email = page.getByRole("textbox", { name: "Email address" });
  await email.fill("maya@example.test");
  await email.press("Tab");
  await expect(page.getByRole("button", { name: "Send code" })).toBeFocused();
  await page.keyboard.press("Enter");

  const code = page.getByRole("textbox", { name: "Email code" });
  await expect(code).toBeFocused();
  await expect(page.getByRole("status")).toHaveText(
    "Code sent to maya@example.test.",
  );
  await page.keyboard.type("123456");
  await expect(code).toHaveValue("123456");
});
