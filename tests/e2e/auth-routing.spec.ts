import { expect, test } from "@playwright/test";

test.describe("FlexMeet — Auth, Routing & RBAC Regression Matrix", () => {
  test("unauthenticated /admin and /admin/permissions redirect cleanly to /login with next param", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // /admin must not 404; must redirect to /login?next=%2Fadmin%2Fdashboard
    const adminRes = await page.goto("/admin");
    expect(adminRes?.status()).toBeLessThan(400);
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fdashboard/);
    await expect(
      page.getByRole("heading", { name: "Masuk ke akun" })
    ).toBeVisible();

    // /admin/permissions must not remain stuck on "Mengalihkan ke halaman masuk…"
    const permRes = await page.goto("/admin/permissions");
    expect(permRes?.status()).toBeLessThan(400);
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fpermissions/);
    await expect(
      page.getByRole("heading", { name: "Masuk ke akun" })
    ).toBeVisible();

    // Signing in as admin returns directly to /admin/permissions
    await page.getByLabel("Email").fill("raka@flexbox.id");
    await page.getByRole("textbox", { name: /kata sandi/i }).fill("admin12345");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/permissions$/);
    await expect(
      page.getByRole("heading", { name: "Pengajuan izin", exact: true })
    ).toBeVisible();

    // Refresh keeps admin session intact on /admin/permissions
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/permissions$/);
    await expect(
      page.getByRole("heading", { name: "Pengajuan izin", exact: true })
    ).toBeVisible();

    // Authorized admin visiting /admin lands on /admin/dashboard
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/dashboard$/);
    await expect(
      page.getByRole("heading", { name: "Dashboard admin" })
    ).toBeVisible();

    // Authenticated admin visiting /dashboard redirects to /admin/dashboard
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    // Authenticated admin visiting /login redirects to /admin/dashboard
    await page.goto("/login");
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    // Logout revokes access and blocks back/direct access to /admin/permissions
    await page.getByRole("button", { name: "Keluar dari akun admin" }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/admin/permissions");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fpermissions/);

    expect(consoleErrors).toEqual([]);
  });

  test("authenticated member accessing /admin or /admin/permissions gets Access Denied without stuck redirect or admin shell leak", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");
    await page.getByLabel("Email").fill("nara@example.com");
    await page.getByRole("textbox", { name: /kata sandi/i }).fill("flexbox2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Visiting /admin/permissions as member must show "Akses ditolak" (never stuck)
    await page.goto("/admin/permissions");
    await expect(
      page.getByRole("heading", { name: "Akses ditolak" })
    ).toBeVisible();
    await expect(
      page.getByText("Mengalihkan ke halaman masuk")
    ).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Navigasi admin" })
    ).toHaveCount(0);

    // Zero horizontal overflow on mobile access denied view
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(mobileOverflow).toBeLessThanOrEqual(1);

    // Desktop viewport check on /admin access denied
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Akses ditolak" })
    ).toBeVisible();
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(desktopOverflow).toBeLessThanOrEqual(1);

    await page.getByRole("link", { name: "Kembali ke beranda" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    expect(consoleErrors).toEqual([]);
  });

  test("cross-tab logout isolates sessions — logging out from one tab does not affect the other", async ({
    context,
  }) => {
    const page1 = await context.newPage();
    await page1.setViewportSize({ width: 1440, height: 900 });
    await page1.goto("/login");
    await page1.getByLabel("Email").fill("raka@flexbox.id");
    await page1
      .getByRole("textbox", { name: /kata sandi/i })
      .fill("admin12345");
    await page1.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page1).toHaveURL(/\/admin\/dashboard$/);

    // Wait for mock session state to persist before opening a second tab.
    await expect(
      page1.getByRole("heading", { name: "Dashboard admin" })
    ).toBeVisible();

    await page1.goto("/admin/permissions");
    await expect(
      page1.getByRole("heading", { name: "Pengajuan izin", exact: true })
    ).toBeVisible();

    // Mock mode keeps the session in sessionStorage (tab-scoped by design), so
    // each tab opens its own session; logging out of one must not touch the other.
    const page2 = await context.newPage();
    await page2.setViewportSize({ width: 1440, height: 900 });
    await page2.goto("/login");
    await page2.getByLabel("Email").fill("raka@flexbox.id");
    await page2
      .getByRole("textbox", { name: /kata sandi/i })
      .fill("admin12345");
    await page2.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(
      page2.getByRole("heading", { name: "Dashboard admin" })
    ).toBeVisible();

    // logout from tab2 should NOT redirect tab1 (per-tab isolation)
    await page2.getByRole("button", { name: "Keluar dari akun admin" }).click();
    // tab2 should go to login
    await expect(page2).toHaveURL(/\/login$/);
    // tab1 should stay on permissions (its session is isolated)
    await expect(page1).toHaveURL(/\/admin\/permissions/);
    await expect(
      page1.getByRole("heading", { name: "Pengajuan izin", exact: true })
    ).toBeVisible();

    await page2.close();
  });

  test("nonexistent routes return 404", async ({ page }) => {
    const res1 = await page.goto("/rute-tidak-ada");
    expect(res1?.status()).toBe(404);

    const res2 = await page.goto("/admin/rute-tidak-ada");
    expect(res2?.status()).toBe(404);
  });
});
