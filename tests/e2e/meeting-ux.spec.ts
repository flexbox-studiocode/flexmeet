import { expect, test, type Page } from "@playwright/test";

/**
 * UX revision coverage: reusable confirmation dialog, simplified meeting form,
 * and 24-hour scheduling rules. Runs against the deterministic mock dataset
 * (see playwright.config.ts) so the flows are reproducible.
 */

async function loginAsAdmin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("raka@flexbox.id");
  await page.getByRole("textbox", { name: /kata sandi/i }).fill("admin12345");
  const submit = page.getByRole("button", { name: "Masuk", exact: true });
  const dashboard = page.getByRole("heading", { name: "Dashboard admin" });
  // The dev server compiles routes on first hit, so a click that lands before
  // React hydrates is a no-op: retry until the dashboard actually renders.
  await expect(async () => {
    await submit.click();
    await expect(dashboard).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 120_000, intervals: [2_000] });
}

const dialog = (page: Page) => page.getByRole("dialog");

/** Fill the schedule block of the new-meeting form. */
async function fillSchedule(
  page: Page,
  times: {
    start: string;
    end: string;
    open: string;
    late: string;
    close: string;
  }
) {
  await page.locator("#mtg-start").fill(times.start);
  await page.locator("#mtg-end").fill(times.end);
  await page.locator("#mtg-open").fill(times.open);
  await page.locator("#mtg-late").fill(times.late);
  await page.locator("#mtg-close").fill(times.close);
}

const DEFAULT_WINDOW = {
  start: "09:00",
  end: "10:00",
  open: "08:55",
  late: "09:10",
  close: "09:20",
};

test.describe("Confirmation dialog (replaces window.confirm)", () => {
  test("delete dialog shows meeting detail, traps focus, closes on Escape and returns focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page);
    await page.goto("/admin/meetings");

    const deleteRow = page.getByRole("row").filter({ hasText: "19 Des" });
    await expect(deleteRow).toHaveCount(1);
    await expect(deleteRow.getByRole("button", { name: "Hapus" })).toHaveCount(1);
    await deleteRow.getByRole("button", { name: "Hapus" }).click();

    const dlg = dialog(page);
    await expect(dlg).toBeVisible();
    await expect(dlg).toHaveAccessibleName("Hapus pertemuan?");
    await expect(dlg).toHaveAttribute("aria-modal", "true");
    // Object detail: meeting name, date and time range.
    await expect(dlg).toContainText("Sync Tim Mingguan");
    await expect(dlg).toContainText("19 Desember 2026");
    await expect(dlg).toContainText("09:00–10:00 WIB");
    // Consequence copy explains the hard-delete rule.
    await expect(dlg).toContainText("riwayat kehadiran");

    // Focus starts inside the dialog and Tab keeps it there.
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const node = document.querySelector('[role="dialog"]');
        return Boolean(node && node.contains(document.activeElement));
      });
      expect(inside).toBe(true);
    }

    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);

    // Focus returns to the button that opened the dialog.
    const focusedLabel = await page.evaluate(
      () => document.activeElement?.textContent?.trim() ?? ""
    );
    expect(focusedLabel).toContain("Hapus");
  });

  test("cancel dialog confirms with a state change and keeps history", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page);
    await page.goto("/admin/meetings");

    // Cancel is available on an ongoing meeting with records (e.g. 5 Des).
    const cancelRow = page.getByRole("row").filter({ hasText: "5 Des" });
    await expect(cancelRow).toHaveCount(1);
    await expect(cancelRow.getByRole("button", { name: "Batalkan" })).toHaveCount(1);
    await cancelRow.getByRole("button", { name: "Batalkan" }).click();

    const dlg = dialog(page);
    await expect(dlg).toHaveAccessibleName("Batalkan pertemuan?");
    await expect(dlg).toContainText("Sync Tim Mingguan");
    await expect(dlg).toContainText("Riwayat kehadiran tetap tersimpan");

    // Cancel button aborts without touching the meeting.
    await dlg.getByRole("button", { name: "Batal", exact: true }).click();
    await expect(dlg).toHaveCount(0);
    await expect(cancelRow).toHaveCount(1);

    await cancelRow.getByRole("button", { name: "Batalkan" }).click();
    await dialog(page)
      .getByRole("button", { name: "Batalkan pertemuan" })
      .click();

    await expect(page.getByText("Pertemuan dibatalkan").first()).toBeVisible();
    await expect(cancelRow).toContainText("Dibatalkan");
    // No native dialog was used: the page is still interactive.
    await expect(page.getByRole("heading", { name: "Pertemuan", level: 1 })).toBeVisible();
  });

  test("deleting a meeting without history removes it; completed meetings offer no delete", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page);
    await page.goto("/admin/meetings");

    // A completed meeting keeps its history: neither action is offered.
    const completedRow = page.getByRole("row").filter({ hasText: "14 Nov" });
    await expect(completedRow).toHaveCount(1);
    await expect(completedRow.getByRole("button", { name: "Hapus" })).toHaveCount(0);
    await expect(
      completedRow.getByRole("button", { name: "Batalkan" })
    ).toHaveCount(0);

    // A deletable meeting (no attendance records): 19 Des.
    const deleteRow = page.getByRole("row").filter({ hasText: "19 Des" });
    await expect(deleteRow).toHaveCount(1);
    await deleteRow.getByRole("button", { name: "Hapus" }).click();
    const dlg = dialog(page);
    await expect(dlg).toContainText("19 Desember 2026");
    await dlg.getByRole("button", { name: "Hapus permanen" }).click();

    await expect(page.getByText("Pertemuan dihapus").first()).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "19 Des" })).toHaveCount(0);
  });
});

test.describe("Meeting form", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page);
    await page.goto("/admin/meetings/new");
    await expect(
      page.getByRole("heading", { name: "Buat pertemuan" })
    ).toBeVisible();
  });

  test("empty submit shows per-field errors, keeps input and sends no request", async ({
    page,
  }) => {
    await page.locator("#mtg-title").fill("Rapat Anggaran");
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();

    // Errors sit next to their own field instead of one banner at the top.
    await expect(
      page
        .getByText("Masukkan waktu valid dengan format 24 jam (00:00–23:59).")
        .first()
    ).toBeVisible();
    await expect(page.getByText("Pilih minimal 1 peserta untuk pertemuan.")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/meetings\/new$/);

    // The typed values survive the failed submit.
    await expect(page.locator("#mtg-title")).toHaveValue("Rapat Anggaran");

    // A partially filled time survives too (the field, not the validator, keeps it).
    await page.locator("#mtg-start").fill("09:00");
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(page.locator("#mtg-start")).toHaveValue("09:00");
  });

  test("24-hour helper labels, timeline preview and no AM/PM anywhere", async ({
    page,
  }) => {
    await page.locator("#mtg-start").fill("09:00");
    await page.locator("#mtg-end").fill("10:00");
    await page.locator("#mtg-open").fill("08:55");
    await page.locator("#mtg-late").fill("09:10");
    await page.locator("#mtg-close").fill("09:20");

    await expect(
      page.getByText("Waktu mulai adalah waktu ketika rapat dimulai.")
    ).toBeVisible();
    await expect(
      page.getByText("Waktu selesai adalah waktu ketika rapat berakhir.")
    ).toBeVisible();
    await expect(page.getByTestId("checkin-timeline")).toContainText("08:55");
    await expect(page.getByTestId("checkin-timeline")).toContainText("09:20");
    await expect(page.getByTestId("meeting-summary")).toContainText("09:00 – 10:00 WIB");

    await expect(page.locator("body")).not.toContainText(/\b(AM|PM)\b/);
  });

  test("saves a one-time meeting at 09:00 exactly once", async ({ page }) => {
    const title = `Rapat Satu Kali ${Date.now()}`;
    await page.locator("#mtg-title").fill(title);
    await fillSchedule(page, DEFAULT_WINDOW);
    await page.getByRole("checkbox", { name: /Nara Putri/ }).check();
    await expect(page.getByText("1 peserta dipilih")).toBeVisible();

    await page.getByRole("button", { name: "Simpan pertemuan" }).click();

    await expect(page).toHaveURL(/\/admin\/meetings$/);
    await expect(
      page.getByRole("cell", { name: title, exact: true })
    ).toHaveCount(1);
  });

  test("accepts 16:20 end time and the 23:59 boundary", async ({ page }) => {
    const afternoon = `Rapat Sore ${Date.now()}`;
    await page.locator("#mtg-title").fill(afternoon);
    await fillSchedule(page, {
      start: "15:00",
      end: "16:20",
      open: "14:50",
      late: "15:10",
      close: "15:30",
    });
    await page.getByRole("checkbox", { name: /Nara Putri/ }).check();
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(page).toHaveURL(/\/admin\/meetings$/);
    await expect(page.getByRole("cell", { name: afternoon, exact: true })).toBeVisible();

    await page.goto("/admin/meetings/new");
    const midnight = `Rapat Malam ${Date.now()}`;
    await page.locator("#mtg-title").fill(midnight);
    await fillSchedule(page, {
      start: "23:00",
      end: "23:59",
      open: "22:55",
      late: "23:10",
      close: "23:30",
    });
    await page.getByRole("checkbox", { name: /Nara Putri/ }).check();
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(page).toHaveURL(/\/admin\/meetings$/);
    await expect(page.getByRole("cell", { name: midnight, exact: true })).toBeVisible();
  });

  test("rejects an invalid time, an end before the start, and a late bound outside the window", async ({
    page,
  }) => {
    await page.locator("#mtg-title").fill("Rapat Validasi");
    await page.getByRole("checkbox", { name: /Nara Putri/ }).check();

    // End earlier than start.
    await fillSchedule(page, { ...DEFAULT_WINDOW, start: "10:00", end: "09:00" });
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(
      page.getByText(/Pertemuan lintas tengah malam belum didukung/)
    ).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/meetings\/new$/);

    // Late boundary after the check-in window closes.
    await fillSchedule(page, { ...DEFAULT_WINDOW, late: "09:40" });
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(
      page.getByText(
        "Batas terlambat harus berada di antara waktu check-in dibuka dan ditutup."
      )
    ).toBeVisible();

    // Impossible HH:mm.
    await fillSchedule(page, { ...DEFAULT_WINDOW, start: "25:99" });
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(
      page
        .getByText("Masukkan waktu valid dengan format 24 jam (00:00–23:59).")
        .first()
    ).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/meetings\/new$/);
  });

  test("participants: search, select all results, clear all, and required check", async ({
    page,
  }) => {
    await page.locator("#mtg-title").fill("Rapat Peserta");
    await fillSchedule(page, DEFAULT_WINDOW);

    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(page.getByText("Pilih minimal 1 peserta untuk pertemuan.")).toBeVisible();

    await page.getByRole("searchbox", { name: "Cari anggota" }).fill("Nara");
    await page.getByRole("button", { name: "Pilih semua hasil pencarian" }).click();
    await expect(page.getByText("1 peserta dipilih")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /Nara Putri/ })).toBeChecked();

    await page.getByRole("button", { name: "Hapus semua pilihan" }).click();
    await expect(page.getByText("0 peserta dipilih")).toBeVisible();

    // Picking someone clears the participant error.
    await page.getByRole("searchbox", { name: "Cari anggota" }).fill("");
    await page.getByRole("checkbox", { name: /Bayu Pratama/ }).check();
    await expect(page.getByText("Pilih minimal 1 peserta untuk pertemuan.")).toHaveCount(0);
  });

  test("recurring form previews the schedule before saving the series", async ({
    page,
  }) => {
    await page.goto("/admin/meetings/new?type=recurring");
    await expect(
      page.getByRole("heading", { name: "Buat seri berulang" })
    ).toBeVisible();

    await page.locator("#mtg-title").fill("Seri Regresi");
    await fillSchedule(page, DEFAULT_WINDOW);
    await page.getByRole("checkbox", { name: /Nara Putri/ }).check();
    await page.getByRole("button", { name: "Tinjau jadwal" }).click();

    await expect(
      page.getByRole("heading", { name: "Ringkasan seri berulang" })
    ).toBeVisible();
    await expect(page.getByText(/Jadwal yang akan dibuat/)).toBeVisible();
    await expect(page.getByTestId("meeting-summary")).toContainText("pertemuan");

    await page.getByRole("button", { name: "Simpan seri" }).click();
    await expect(page).toHaveURL(/\/admin\/meetings$/);
    await expect(page.getByText("Seri berulang disimpan").first()).toBeVisible();
    await expect(
      page.getByRole("cell", { name: "Seri Regresi", exact: true }).first()
    ).toBeVisible();
  });
});
