import { expect, test, type Page } from "@playwright/test";

async function loginAsAdmin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("raka@flexbox.id");
  await page.getByRole("textbox", { name: /kata sandi/i }).fill("admin12345");
  const submit = page.getByRole("button", { name: "Masuk", exact: true });
  const dashboard = page.getByRole("heading", { name: "Dashboard admin" });
  await expect(async () => {
    await submit.click();
    await expect(dashboard).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 120_000, intervals: [2_000] });
}

test.describe("FlexBox branding, meeting delete and attendance recap", () => {
  test("brand metadata, favicon, apple icon and Open Graph use FlexBox assets", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");

    await expect(page).toHaveTitle(/FlexBox/);
    await expect(page.locator('link[rel~="icon"]').first()).toHaveAttribute(
      "href",
      /\/images\/flexbox-logo-mark\.png/
    );
    await expect(page.locator('link[rel="apple-touch-icon"]').first()).toHaveAttribute(
      "href",
      /\/images\/flexbox-logo-mark\.png/
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      /FlexBox Attendance/
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /\/images\/flexbox-wordmark\.png/
    );

    const brandMark = page.locator('img[src="/images/flexbox-logo-mark.png"]').first();
    const brandWordmark = page.locator('img[src="/images/flexbox-wordmark.png"]').first();
    await expect(brandMark).toBeVisible();
    await expect(brandWordmark).toBeVisible();
  });

  test("deleting a meeting with an open session returns 409 and navigates to session control", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page);
    await page.goto("/admin/meetings");

    // Open a session for the scheduled meeting without attendance or leave history.
    const row = page
      .getByRole("row")
      .filter({ hasText: "Sync Tim Mingguan" })
      .filter({ hasText: "19 Des" });
    await expect(row).toHaveCount(1);
    await row.getByRole("link", { name: "Buka absensi" }).click();
    await expect(page).toHaveURL(/\/admin\/attendance\/open\?meetingId=mtg-dec19/);
    await page.getByRole("button", { name: "Buka absensi" }).click();
    await expect(page).toHaveURL(/\/admin\/attendance\?meetingId=mtg-dec19/);

    await page.goto("/admin/meetings");
    const openRow = page
      .getByRole("row")
      .filter({ hasText: "Sync Tim Mingguan" })
      .filter({ hasText: "19 Des" });
    await expect(openRow).toHaveCount(1);
    await openRow.getByRole("button", { name: "Hapus" }).click();

    const deleteDialog = page.getByRole("dialog", { name: "Hapus pertemuan?" });
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole("button", { name: "Hapus permanen" }).click();

    const blocked = page.getByRole("dialog", { name: "Sesi absensi masih dibuka" });
    await expect(blocked).toBeVisible();
    await expect(blocked).toContainText(
      "Tutup sesi absensi terlebih dahulu sebelum menghapus pertemuan."
    );
    await blocked.getByRole("button", { name: "Buka kontrol absensi" }).click();
    await expect(page).toHaveURL(/\/admin\/attendance\?meetingId=mtg-dec19/);
  });

  test("attendance recap respects the meeting filter and uses server report rules", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page);

    await page.goto("/admin/records?meetingId=mtg-dec02");
    await expect(
      page.getByRole("heading", { name: "Rekap kehadiran" })
    ).toBeVisible();

    // Filtering by one completed meeting leaves exactly one qualifying meeting.
    const qualifyingCard = page
      .getByText("Pertemuan wajib", { exact: true })
      .locator("..");
    await expect(qualifyingCard).toContainText("1");

    // Per-member table renders required/attendance columns from the report.
    await page.getByRole("tab", { name: "Per anggota" }).click();
    await expect(page.getByRole("columnheader", { name: "Wajib" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Tinjauan" })).toBeVisible();

    // Search narrows the member recap to the matching member only.
    await page.getByLabel("Cari anggota atau pertemuan").fill("Nara Putri");
    await expect(page.getByRole("row").filter({ hasText: "Nara Putri" })).toHaveCount(1);

    // Per-meeting detail view shows finalized records, never fabricated ones.
    await page.getByRole("tab", { name: "Per pertemuan" }).click();
    await expect(page.getByRole("row").filter({ hasText: "Nara Putri" })).toHaveCount(1);
    await expect(
      page.getByRole("row").filter({ hasText: "Nara Putri" })
    ).toContainText("Review Sprint");
  });
});
