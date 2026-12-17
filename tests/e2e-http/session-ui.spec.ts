import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, role: "ADMIN" | "MEMBER") {
  await page.goto("/login");
  const submit = page.getByRole("button", { name: "Masuk", exact: true });
  await expect(submit).toBeEnabled();
  await page.getByLabel("Email").fill(process.env[`FLEXMEET_${role}_EMAIL`]!);
  await page.locator("#login-password").fill(process.env[`FLEXMEET_${role}_PASSWORD`]!);
  await submit.click();
  await expect(page).toHaveURL(/dashboard$/);
}

// Opt in only with an isolated seed. This journey creates and closes a meeting.
test("presented QR reaches a member receipt and the same meeting's final recap", async ({
  page: admin,
  browser,
  baseURL,
}) => {
  test.skip(process.env.FLEXMEET_SESSION_QA !== "true", "Requires an isolated local seed");
  const time = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour12: false });
  test.skip(time < "00:05" || time >= "23:40", "Keep the session within one WIB date");
  const title = `Koordinasi produk dan evaluasi pengujian platform FlexBox sebelum peluncuran ${Date.now()}`;
  await admin.setViewportSize({ width: 1440, height: 900 });
  await signIn(admin, "ADMIN");
  await admin.getByRole("link", { name: "Buat pertemuan" }).click();
  await admin.locator("#mtg-title").fill(title);
  for (const [key, value] of Object.entries({
    start: "00:05",
    end: "23:55",
    open: "00:01",
    late: "23:45",
    close: "23:50",
  })) {
    await admin.locator("#mtg-" + key).fill(value);
  }
  await admin.getByRole("checkbox", { name: /Nara Putri/ }).check();
  await admin.getByRole("button", { name: "Simpan pertemuan" }).click();
  const row = admin.getByRole("row").filter({ hasText: title });
  await row.getByRole("link", { name: /Atur absensi|Buka absensi/ }).click();
  await admin.getByRole("button", { name: "Buka absensi" }).click();
  await admin.getByRole("link", { name: "Tampilkan QR besar" }).click();
  const code = admin.getByLabel("Kode QR Absensi");
  await expect(code.locator("svg")).toBeVisible();
  const png = await code.screenshot();
  await admin.getByRole("link", { name: "Kembali" }).click();
  const member = await browser.newPage({ baseURL, viewport: { width: 360, height: 800 } });
  try {
    await signIn(member, "MEMBER");
    await member
      .getByRole("region", { name: "Pertemuan aktif" })
      .filter({ hasText: title })
      .getByRole("link", { name: "Scan QR" })
      .click();
    await member
      .getByLabel("Foto kode QR")
      .setInputFiles({ name: "meeting.png", mimeType: "image/png", buffer: png });
    await expect(member.getByRole("heading", { name: "Check-in berhasil" })).toBeVisible();
    await expect(member.getByRole("main")).toContainText(title);
    await member.reload();
    await member.getByRole("link", { name: "Lihat rekap absensi" }).click();
    await member.getByRole("link", { name: new RegExp(title) }).click();
    await expect(member.getByRole("heading", { name: "Check-in berhasil" })).toBeVisible();
    await expect(admin.getByRole("list", { name: "Peserta sesi" })).toContainText("Hadir", {
      timeout: 25000,
    });
    await admin.getByRole("button", { name: "Tutup absensi" }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Tutup absensi" }).click();
    await admin.getByRole("link", { name: "Lihat rekap" }).click();
    const result = admin.getByRole("row").filter({ hasText: title });
    await expect(result).toContainText("Nara Putri");
    await expect(result).toContainText("Hadir");
    await expect(result).toContainText("QR");
    const download = admin.waitForEvent("download");
    await admin.getByRole("button", { name: "Ekspor Excel" }).click();
    expect(await (await download).failure()).toBeNull();
  } finally {
    await member.close();
  }
});

test("an admin can recover from a failed initial snapshot without losing the session", async ({ page }) => {
  test.skip(!process.env.FLEXMEET_ADMIN_EMAIL || !process.env.FLEXMEET_ADMIN_PASSWORD, "Needs an admin");
  await signIn(page, "ADMIN");
  await expect(page.getByRole("heading", { name: "Dashboard admin" })).toBeVisible();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/bootstrap", async route => {
    await gate;
    await route.fulfill({ status: 503, json: { message: "Test outage" } });
  });
  await page.reload();
  try {
    await expect(page.getByRole("status", { name: "Memuat ruang admin" })).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByRole("heading", { name: "Data admin gagal dimuat" })).toBeVisible();
  await page.unroute("**/api/bootstrap");
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard admin" })).toBeVisible();
});
