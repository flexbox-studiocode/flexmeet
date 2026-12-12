import { expect, test } from "@playwright/test";

/**
 * Real backend smoke journey (HTTP + PostgreSQL), separate from the mock suite.
 * Skips unless credentials are exported. See playwright.http.config.ts.
 */
const adminEmail = process.env.FLEXMEET_ADMIN_EMAIL;
const adminPassword = process.env.FLEXMEET_ADMIN_PASSWORD;
const memberEmail = process.env.FLEXMEET_MEMBER_EMAIL;
const memberPassword = process.env.FLEXMEET_MEMBER_PASSWORD;

async function signIn(
  page: import("@playwright/test").Page,
  email: string,
  password: string
) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /kata sandi/i }).fill(password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

test.describe("FlexMeet real HTTP backend", () => {
  test.skip(
    !adminEmail || !adminPassword || !memberEmail || !memberPassword,
    "Set FLEXMEET_ADMIN_*/FLEXMEET_MEMBER_* to run the real HTTP suite."
  );

  test("admin signs in against real backend and loads dashboard", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, adminEmail!, adminPassword!);

    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await expect(
      page.getByRole("heading", { name: "Dashboard admin" })
    ).toBeVisible();
  });

  test("member signs in against real backend and loads dashboard", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, memberEmail!, memberPassword!);

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: /Halo,/ })).toBeVisible();
  });

  test("invalid credentials are rejected", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(adminEmail!);
    await page.getByRole("textbox", { name: /kata sandi/i }).fill("wrong-password-123");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(
      page.getByText("Email atau kata sandi tidak valid.")
    ).toBeVisible();
  });
});
