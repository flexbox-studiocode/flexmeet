import { expect, test } from "@playwright/test";
import QRCode from "qrcode";
import { createInitialSeed } from "../../src/mocks/seed";

test.describe("FlexMeet — End-to-End Member & Admin Journeys + Responsive Audit", () => {
  test("Member end-to-end journey: login, QR check-in, duplicate guard, token expired, recap, streak, permissions, profil dihapus", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");

    // Validation check on empty submit
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page.getByText("Masukkan alamat email yang valid.")).toBeVisible();

    // Sign in as Member
    await page.getByLabel("Email").fill("nara@example.com");
    await page.getByRole("textbox", { name: /kata sandi/i }).fill("flexbox2026");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: "Halo, Nara!" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sync Tim Mingguan" })).toBeVisible();

    // Validate expired tokens against the mock service, then exercise the
    // actual image decoder with denied camera permissions.
    await page.goto("/token");
    await expect(page.getByRole("heading", { name: "Check-in pakai token" })).toBeVisible();
    await page.getByLabel(/Token cadangan/).fill("6027 1904");
    await page.getByRole("button", { name: "Konfirmasi check-in" }).click();
    await expect(page.locator("#token-error")).toContainText("Token ini sudah kedaluwarsa");
    await page.goto("/dashboard");
    await page.getByRole("region", { name: "Pertemuan aktif" }).getByRole("link", { name: "Scan QR" }).click();
    await expect(page).toHaveURL(/\/scan/);
    await expect(page.getByRole("heading", { name: "Pindai kode QR" })).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        value: { getUserMedia: () => Promise.reject(new DOMException("", "NotAllowedError")) },
      });
    });
    await page.getByRole("button", { name: "Aktifkan kamera" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("Izin kamera ditolak");
    const photo = page.getByLabel("Foto kode QR");
    await photo.setInputFiles({
      name: "other.png", mimeType: "image/png", buffer: await QRCode.toBuffer("https://example.org"),
    });
    await expect(page.locator("main").getByRole("alert")).toContainText("bukan QR absensi");
    const credential = createInitialSeed().attendanceSessions.find((item) => item.status === "open")!.qrCodeValue!;
    await photo.setInputFiles({
      name: "meeting.png", mimeType: "image/png", buffer: await QRCode.toBuffer(credential),
    });
    await expect(page).toHaveURL(/\/checkin\/success/);
    await expect(page.getByRole("heading", { name: "Check-in berhasil" })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Streak saat ini · 5 pertemuan")).toBeVisible();

    // Re-visiting Scan QR must show duplicate prevention ("Sudah check-in")
    await page.goto("/scan");
    await expect(page.getByRole("heading", { name: "Sudah check-in" })).toBeVisible();

    // Missing meetings and fabricated receipt URLs cannot produce a success.
    await page.goto("/scan?meetingId=missing");
    await expect(page.getByRole("heading", { name: "Absensi ditutup" })).toBeVisible();
    await page.goto("/checkin/success?method=qr&recordId=missing");
    await expect(page.getByRole("heading", { name: "Bukti kehadiran tidak ditemukan" })).toBeVisible();

    // Verify Rekap Absensi & Streak
    await page.goto("/attendance");
    await expect(page.getByRole("heading", { name: "Riwayat kehadiran" })).toBeVisible();
    await page.goto("/streak");
    await expect(page.getByRole("heading", { name: "Streak kehadiran" })).toBeVisible();

    // Permission submission flow + validation
    await page.goto("/permissions");
    await expect(page.getByRole("heading", { name: "Pengajuan izin", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Ajukan izin" }).click();
    await expect(page).toHaveURL(/\/permissions\/new/);

    await page.getByRole("button", { name: "Kirim pengajuan" }).click();
    await expect(page.getByText(/Alasan wajib diisi/)).toBeVisible();

    await page.getByLabel("Alasan wajib").fill("Agenda keluarga");
    await page.getByLabel("Keterangan tambahan (opsional)").fill("Ada acara keluarga di luar kota.");
    await page.getByRole("button", { name: "Kirim pengajuan" }).click();

    // Success popup only appears after the API call succeeds.
    await expect(
      page.getByRole("heading", { name: "Pengajuan berhasil dikirim" })
    ).toBeVisible();
    await expect(page.getByText("Menunggu", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Lihat pengajuan" }).click();
    await expect(page).toHaveURL(/\/permissions\/[a-z0-9-]+$/);

    // Detail izin
    await page.goto("/permissions/lr-nara-nov21");
    await expect(page.getByRole("heading", { name: "Izin disetujui" })).toBeVisible();

    // Profil mandiri sudah dihapus: rute lama dialihkan ke dashboard
    await page.goto("/profile");
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/profile/password");
    await expect(page).toHaveURL(/\/dashboard/);

    // Navigasi anggota tidak lagi memuat tautan Profil
    await expect(page.getByRole("link", { name: "Profil" })).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test("Admin end-to-end journey: demo login, recurring series preview, participants, attendance control, members, correction logs, permissions, reports, settings", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.getByLabel("Email").fill("raka@flexbox.id");
    await page.getByRole("textbox", { name: /kata sandi/i }).fill("admin12345");
    const submit = page.getByRole("button", { name: "Masuk", exact: true });
    const dashboard = page.getByRole("heading", { name: "Dashboard admin" });
    // The dev server compiles routes on first hit; a click before hydration is
    // a no-op, so retry until the dashboard actually renders.
    await expect(async () => {
      await submit.click();
      await expect(dashboard).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 120_000, intervals: [2_000] });
    await expect(page).toHaveURL(/\/admin\/dashboard/);

    // Meetings -> Recurring series -> Preview -> Save
    await page.getByRole("link", { name: "Pertemuan", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/meetings/);

    await page.getByRole("link", { name: "Buat pertemuan" }).click();
    await expect(page).toHaveURL(/\/admin\/meetings\/new/);
    await page.getByRole("button", { name: "Berulang" }).click();
    await expect(page.getByRole("heading", { name: "Buat seri berulang" })).toBeVisible();

    await page.locator("#mtg-title").fill("Seri E2E Admin");
    await page.locator("#mtg-start").fill("09:00");
    await page.locator("#mtg-end").fill("10:00");
    await page.locator("#mtg-open").fill("08:55");
    await page.locator("#mtg-late").fill("09:10");
    await page.locator("#mtg-close").fill("09:20");
    await page.getByRole("checkbox", { name: /Nara Putri/ }).check();
    await page.getByRole("button", { name: "Tinjau jadwal" }).click();
    await expect(page.getByRole("heading", { name: "Ringkasan seri berulang" })).toBeVisible();
    await page.getByRole("button", { name: "Simpan seri" }).click();
    await expect(page).toHaveURL(/\/admin\/meetings/);

    // Participants management
    await page.goto("/admin/meetings/mtg-dec12/participants");
    await expect(page.getByRole("heading", { name: "Daftar peserta" })).toBeVisible();
    await page.getByRole("button", { name: "Simpan peserta" }).click();
    await expect(page).toHaveURL(/\/admin\/meetings/);

    // Attendance Control: generate token, regenerate QR, confirm close modal
    await page.goto("/admin/attendance");
    await expect(page.getByRole("heading", { name: "Kontrol absensi" })).toBeVisible();
    await page.getByRole("button", { name: "Buat token" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Buat token baru" }).click();
    await expect(page.getByTestId("admin-backup-token")).toBeVisible();
    await page.getByRole("button", { name: "Perbarui QR" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Perbarui QR" }).click();

    await page.getByRole("button", { name: "Tutup absensi" }).click();
    await expect(page.getByRole("heading", { name: "Tutup absensi sekarang?" })).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Tutup absensi" }).click();
    await expect(page.getByRole("heading", { name: "Hasil akhir" })).toBeVisible();

    // Open Attendance page
    await page.goto("/admin/attendance/open?meetingId=mtg-dec12");
    await expect(page.getByRole("heading", { name: "Buka absensi" })).toBeVisible();

    // Member provisioning & activation link
    await page.goto("/admin/members");
    await expect(page.getByRole("heading", { name: "Anggota", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Buat akun anggota" }).click();
    await page.getByLabel("Nama lengkap").fill("Salsa Rahma");
    await page.getByLabel("Email").fill("salsa@example.com");
    await page.getByLabel("Kode anggota").fill("FB-025");
    await page.getByRole("button", { name: "Simpan anggota" }).click();
    await expect(page.getByRole("heading", { name: "Aktivasi dikirim" })).toBeVisible();

    // Suspend & reactivate member
    await page.goto("/admin/members/usr-nara");
    await expect(page.getByRole("heading", { name: "Kelola anggota" })).toBeVisible();
    await page.getByRole("button", { name: "Tangguhkan akun" }).click();
    await page.getByRole("button", { name: "Ya, tangguhkan" }).click();
    await expect(page.getByRole("heading", { name: "Akun ditangguhkan" })).toBeVisible();
    await page.getByRole("button", { name: "Aktifkan kembali" }).click();
    await expect(page.getByRole("heading", { name: "Kelola anggota" })).toBeVisible();

    // Attendance records -> Correction -> Audit Log
    await page.goto("/admin/records");
    await expect(page.getByRole("heading", { name: "Rekap kehadiran" })).toBeVisible();
    await page.getByRole("link", { name: "Koreksi →" }).first().click();
    await expect(page.getByRole("heading", { name: "Koreksi kehadiran" })).toBeVisible();
    await page.getByLabel("Alasan koreksi wajib").fill("Verifikasi manual oleh penanggung jawab sesi.");
    await page.getByRole("button", { name: "Simpan koreksi" }).click();
    await expect(page).toHaveURL(/\/admin\/records\/logs/);
    await expect(page.getByRole("heading", { name: "Log koreksi kehadiran" })).toBeVisible();

    // Permission Review -> Approve
    await page.goto("/admin/permissions");
    await expect(page.getByRole("heading", { name: "Pengajuan izin", exact: true })).toBeVisible();
    await page.goto("/admin/permissions/lr-dimas-dec05");
    await expect(page.getByRole("heading", { name: "Tinjau pengajuan izin" })).toBeVisible();
    await page.getByRole("button", { name: "Setujui" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Setujui izin" }).click();
    await expect(page.getByText("Keputusan tercatat")).toBeVisible();
    await expect(page.getByText("Pengajuan disetujui.")).toBeVisible();

    // Reports & Per-Member Reports
    await page.goto("/admin/reports");
    await expect(page.getByRole("heading", { name: "Laporan kehadiran" })).toBeVisible();
    await page.getByRole("link", { name: "Per anggota" }).click();
    await expect(page.getByRole("heading", { name: "Laporan per anggota" })).toBeVisible();

    // Settings page was removed; the route must 404 instead of leaking an old shell.
    const removedSettings = await page.goto("/admin/settings");
    expect(removedSettings?.status()).toBe(404);

    const unexpectedConsoleErrors = consoleErrors.filter(
      (message) => !message.includes("status of 404")
    );
    expect(unexpectedConsoleErrors).toEqual([]);
  });

  // One test per viewport: a single 90-navigation chain makes Chromium run out
  // of memory on low-RAM machines and crash the page. Splitting gives every
  // viewport a fresh context, which releases the previous documents.
  const viewports = [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 900 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ];

  const routesToCheck = [
    "/login",
    "/activate",
    "/dashboard",
    "/scan",
    "/token",
    "/attendance",
    "/streak",
    "/permissions",
    "/admin/dashboard",
    "/admin/meetings",
    "/admin/attendance",
    "/admin/members",
    "/admin/records",
    "/admin/permissions",
    "/admin/reports",
  ];

  for (const vp of viewports) {
    test(`Responsive zero-overflow at ${vp.width}px`, async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize(vp);
      for (const route of routesToCheck) {
        await page.goto(route, { waitUntil: "load" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(
          overflow,
          `Horizontal overflow on ${route} at ${vp.width}px`
        ).toBeLessThanOrEqual(1);
      }
    });
  }
});
