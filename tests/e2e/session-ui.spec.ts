import { expect, test, type Page } from "@playwright/test";

async function openAdmin(page: Page) {
  await page.setViewportSize({ width: 320, height: 690 });
  await page.goto("/login");
  const submit = page.getByRole("button", { name: "Masuk", exact: true });
  await expect(submit).toBeEnabled();
  await page.getByLabel("Email").fill("raka@flexbox.id");
  await page.locator("#login-password").fill("admin12345");
  await submit.click();
  await expect(page.getByRole("heading", { name: "Dashboard admin" })).toBeVisible();
}

test("mobile admin can monitor missing participants before the recap exists", async ({ page }) => {
  await openAdmin(page);
  await page.getByRole("link", { name: "Kontrol absensi" }).click();
  await page.getByRole("link", { name: /Pantau/ }).click();
  const list = page.getByRole("list", { name: "Peserta sesi" });
  await expect(list.getByRole("listitem")).toHaveCount(24);
  await page.getByRole("checkbox", { name: "Belum check-in" }).check();
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await page.getByLabel("Cari peserta sesi").fill("Nara");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await page.getByLabel("Cari peserta sesi").fill("zzz-tidak-ada");
  await expect(page.getByText("Peserta tidak ditemukan.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Lihat rekap" })).toHaveCount(0);
});

test("recap filters, empty results and keyboard views stay usable at 320px", async ({ page }) => {
  await openAdmin(page);
  const menu = page.getByRole("button", { name: "Buka menu navigasi" });
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole("link", { name: "Rekap kehadiran" }).click();
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByLabel("Filter status kehadiran").selectOption("late");
  await page.getByRole("button", { name: "Filter (1)" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Terlambat");
  await page.getByLabel("Cari anggota atau pertemuan").fill("tidak-ada-xyz");
  await expect(page.getByText("Tidak ada data sesuai filter.")).toBeVisible();
  await page.getByRole("button", { name: "Hapus filter" }).click();
  await page.getByRole("tab", { name: "Per pertemuan" }).focus();
  for (const name of ["Per anggota", "Ringkasan", "Per pertemuan"]) {
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name, selected: true })).toBeFocused();
    expect(
      await page.getByRole("tabpanel").evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.getByRole("button", { name: "Ekspor Excel" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("database FlexMeet");
});

test("keyboard time picker selects an hour and minute without losing the field", async ({ page }) => {
  await openAdmin(page);
  await page.getByRole("link", { name: "Buat pertemuan" }).click();
  const time = page.locator("#mtg-start");
  await time.press("ArrowDown");
  await expect(page.getByRole("button", { name: "Jam 00" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Menit 27" }).click();
  await expect(time).toHaveValue("06:27");
  await expect(time).toBeFocused();
  await time.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(time).toBeFocused();
});
