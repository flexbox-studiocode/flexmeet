import { expect, test } from "@playwright/test";

test("admin membuat anggota langsung aktif lalu melihatnya di daftar", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("raka@flexbox.id");
  await page.getByRole("textbox", { name: /kata sandi/i }).fill("admin12345");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();

  const suffix = Date.now();
  await page.goto("/admin/members/new");
  await page.getByLabel("Nama lengkap").fill("Sinta Uji");
  await page.getByLabel("Email").fill(`sinta.${suffix}@flexbox.local`);
  await page.getByLabel("Kode anggota").fill(`FB-${suffix % 10000}`);
  await page.getByLabel("Aktifkan langsung").check();
  await page.getByLabel("Kata sandi awal").fill("RahasiaUji123");
  await page.getByRole("button", { name: "Simpan anggota" }).click();

  await expect(page.getByText("Anggota berhasil dibuat")).toBeVisible();
  await page.goto("/admin/members");
  await expect(page.getByText("Sinta Uji")).toBeVisible();
});

test("admin memfilter daftar anggota menurut status", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("raka@flexbox.id");
  await page.getByRole("textbox", { name: /kata sandi/i }).fill("admin12345");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();

  await page.goto("/admin/members");
  await page.getByRole("button", { name: "Ditangguhkan" }).click();
  await expect(page.getByText("Intan Sari")).toBeVisible();
  await expect(page.getByText("Nara Putri")).toHaveCount(0);
});
