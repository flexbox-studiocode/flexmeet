import { expect, test, type Page } from "@playwright/test";

// 1x1 valid transparent PNG bytes for avatar and leave-evidence upload tests
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const TINY_PNG_BUFFER = Buffer.from(TINY_PNG_BASE64, "base64");

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /kata sandi/i }).fill(password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

test.describe("FlexMeet — Comprehensive Functional QA & Regression Suite", () => {
  test("navigation matrix, dashboard links, mobile drawers (Escape & click), and browser history", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // 1. Admin Desktop Complete Sidebar Navigation Matrix
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, "raka@flexbox.id", "admin12345");
    await expect(page).toHaveURL(/\/admin\/dashboard$/);
    await expect(
      page.getByRole("heading", { name: "Dashboard admin" })
    ).toBeVisible();

    const adminSidebarTargets = [
      { label: "Pertemuan", url: /\/admin\/meetings$/, heading: "Pertemuan" },
      {
        label: "Kontrol absensi",
        url: /\/admin\/attendance$/,
        heading: "Kontrol absensi",
      },
      { label: "Anggota", url: /\/admin\/members$/, heading: "Anggota" },
      {
        label: "Rekap kehadiran",
        url: /\/admin\/records$/,
        heading: "Rekap kehadiran",
      },
      {
        label: "Pengajuan izin",
        url: /\/admin\/permissions$/,
        heading: "Pengajuan izin",
      },
      {
        label: "Laporan",
        url: /\/admin\/reports$/,
        heading: "Laporan kehadiran",
      },
      {
        label: "Ringkasan",
        url: /\/admin\/dashboard$/,
        heading: "Dashboard admin",
      },
    ];

    const adminNav = page.getByRole("navigation", { name: "Navigasi admin" });
    for (const item of adminSidebarTargets) {
      await adminNav.getByRole("link", { name: item.label, exact: true }).click();
      await expect(page).toHaveURL(item.url);
      await expect(
        page.getByRole("heading", { name: item.heading, exact: true })
      ).toBeVisible();
    }

    // Browser back/forward navigation stays consistent and authenticated
    await page.goBack();
    await expect(page).toHaveURL(/\/admin\/reports$/);
    await expect(
      page.getByRole("heading", { name: "Laporan kehadiran", exact: true })
    ).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    // Admin Dashboard KPI cards navigate to intended destinations
    await page.getByRole("link", { name: /Anggota aktif/i }).click();
    await expect(page).toHaveURL(/\/admin\/members$/);
    await page.getByLabel("Dashboard Admin FlexBox").first().click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    await page.getByRole("link", { name: /Izin menunggu/i }).click();
    await expect(page).toHaveURL(/\/admin\/permissions(?:\?status=pending)?$/);
    await page.getByLabel("Dashboard Admin FlexBox").first().click();
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    // Admin Mobile Drawer: open -> Escape closes -> reopen -> navigate -> logout
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
    const adminDrawer = page.getByRole("dialog", { name: "Menu navigasi admin" });
    await expect(adminDrawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(adminDrawer).toHaveCount(0);

    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
    await expect(adminDrawer).toBeVisible();
    await adminDrawer
      .getByRole("link", { name: "Pengajuan izin", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/permissions$/);
    await expect(adminDrawer).toHaveCount(0);

    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
    await adminDrawer.getByRole("button", { name: "Keluar dari akun admin" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 2. Member Desktop + Mobile Navigation & Localized Dashboard Labels (DEF-008)
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, "nara@example.com", "flexbox2026");
    await expect(page).toHaveURL(/\/dashboard$/);

    // Desktop attendance table must render localized labels, not raw "qr" / "present" / "late"
    const dashTable = page.locator("table");
    await expect(dashTable.getByText("Hadir").first()).toBeVisible();
    await expect(dashTable.getByText("Terlambat").first()).toBeVisible();
    await expect(dashTable.getByText("QR", { exact: true }).first()).toBeVisible();
    await expect(dashTable.getByText("present")).toHaveCount(0);
    await expect(dashTable.getByText("late")).toHaveCount(0);
    await expect(dashTable.getByText("qr", { exact: true })).toHaveCount(0);

    const memberSidebar = page.getByRole("navigation", {
      name: "Navigasi anggota desktop",
    });
    const memberTargets = [
      { label: "Scan QR", url: /\/scan$/, heading: "Pindai kode QR" },
      { label: "Input token", url: /\/token$/, heading: "Check-in pakai token" },
      {
        label: "Rekap absensi",
        url: /\/attendance$/,
        heading: "Riwayat kehadiran",
      },
      { label: "Streak", url: /\/streak$/, heading: "Streak kehadiran" },
      { label: "Izin", url: /\/permissions$/, heading: "Pengajuan izin" },
      { label: "Beranda", url: /\/dashboard$/, heading: "Halo, Nara!" },
    ];
    for (const item of memberTargets) {
      await memberSidebar
        .getByRole("link", { name: item.label, exact: true })
        .click();
      await expect(page).toHaveURL(item.url);
      await expect(
        page.getByRole("heading", { name: item.heading, exact: true })
      ).toBeVisible();
    }

    // Member Mobile Bottom Nav + Mobile Account Drawer Escape & Logout
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileNav = page.getByRole("navigation", {
      name: "Navigasi anggota",
    });
    await mobileNav.getByRole("link", { name: "Rekap", exact: true }).click();
    await expect(page).toHaveURL(/\/attendance$/);
    await mobileNav.getByRole("link", { name: "Izin", exact: true }).click();
    await expect(page).toHaveURL(/\/permissions$/);
    await mobileNav.getByRole("link", { name: "Beranda", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByRole("button", { name: "Buka menu akun" }).click();
    const memberDrawer = page.getByRole("dialog", { name: "Menu akun anggota" });
    await expect(memberDrawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(memberDrawer).toHaveCount(0);

    await page.getByRole("button", { name: "Buka menu akun" }).click();
    await memberDrawer.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/login$/);

    expect(consoleErrors).toEqual([]);
  });

  test("auth edge cases (suspended, invited, password toggle, account activation) and member leave/streak card exports", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/login");

    // Password visibility toggle
    const pwdInput = page.locator("#login-password");
    await expect(pwdInput).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Tampilkan kata sandi" }).click();
    await expect(pwdInput).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Sembunyikan kata sandi" }).click();
    await expect(pwdInput).toHaveAttribute("type", "password");

    // Suspended user cannot log in
    await loginAs(page, "intan@example.com", "password123");
    await expect(page.locator("main").getByRole("alert")).toContainText("ditangguhkan");
    await expect(page).toHaveURL(/\/login$/);

    // Invited user must activate first
    await loginAs(page, "dimas@example.com", "password123");
    await expect(page.locator("main").getByRole("alert")).toContainText("belum diaktifkan");

    // Activate invited user and verify session + persistence
    await page.goto("/activate?email=dimas%40example.com");
    await expect(
      page.getByRole("heading", { name: "Aktifkan akun" })
    ).toBeVisible();
    await page.locator("#activate-password").fill("RahasiaBaru123");
    await page.locator("#activate-confirm").fill("TidakCocok123");
    await page.getByRole("button", { name: "Aktifkan akun" }).click();
    await expect(
      page.getByText("Konfirmasi kata sandi tidak cocok.")
    ).toBeVisible();

    await page.locator("#activate-confirm").fill("RahasiaBaru123");
    await page.getByRole("button", { name: "Aktifkan akun" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Halo, Dimas!" })).toBeVisible();

    // Streak Achievement Dialog: test size switch & single-extension downloads (DEF-004)
    await page.goto("/streak");
    await page
      .getByRole("button", { name: "Bagikan kartu pencapaian streak" })
      .click();
    const streakDialog = page.getByRole("dialog");
    await expect(streakDialog).toBeVisible();

    await streakDialog.getByLabel(/Ukuran kartu/i).selectOption("landscape");
    await expect(streakDialog.getByText("1920 × 1080 px")).toBeVisible();
    await streakDialog.getByLabel(/Ukuran kartu/i).selectOption("square");
    await expect(streakDialog.getByText("1080 × 1080 px")).toBeVisible();

    const [svgDl] = await Promise.all([
      page.waitForEvent("download"),
      streakDialog.getByRole("button", { name: "SVG" }).click(),
    ]);
    expect(svgDl.suggestedFilename()).toMatch(/^streak-flexmeet-dimas-prakoso\.svg$/);
    expect(svgDl.suggestedFilename()).not.toContain(".png.");

    const [pngDl] = await Promise.all([
      page.waitForEvent("download"),
      streakDialog.getByRole("button", { name: "PNG" }).click(),
    ]);
    expect(pngDl.suggestedFilename()).toMatch(/^streak-flexmeet-dimas-prakoso\.png$/);
    expect(pngDl.suggestedFilename()).not.toContain(".png.png");

    await streakDialog.getByRole("button", { name: "Tutup" }).click();
    await expect(streakDialog).toHaveCount(0);

    // Member Token check-in: invalid inline validation + valid token persistence
    await page.goto("/token");
    await page.getByLabel(/Token cadangan/i).fill("12345678");
    await page.getByRole("button", { name: "Konfirmasi check-in" }).click();
    await expect(page.getByText(/Token tidak cocok/)).toBeVisible();

    await page.getByLabel(/Token cadangan/i).fill("48271904");
    await page.getByRole("button", { name: "Konfirmasi check-in" }).click();
    await expect(page).toHaveURL(/\/checkin\/success\?method=token/);
    await expect(
      page.getByRole("heading", { name: "Check-in berhasil" })
    ).toBeVisible();

    // Reload /attendance and verify Dimas's check-in persisted
    await page.goto("/attendance");
    await page.reload();
    await expect(
      page.getByRole("main").getByText("Sync Tim Mingguan").first()
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByText(/Token\s*·/).first()
    ).toBeVisible();

    // Submit permission with real PNG evidence photo, inspect detail, and withdraw
    await page.goto("/permissions/new");
    await page.getByLabel("Alasan wajib").fill("Pelatihan eksternal");
    await page
      .getByLabel("Keterangan tambahan (opsional)")
      .fill("Menghadiri workshop arsitektur frontend.");
    await page.locator('input[type="file"]').setInputFiles({
      name: "surat-tugas.png",
      mimeType: "image/png",
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByText("surat-tugas.png")).toBeVisible();
    await page.getByRole("button", { name: "Kirim pengajuan" }).click();
    await expect(
      page.getByRole("heading", { name: "Pengajuan berhasil dikirim" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Lihat pengajuan" }).click();
    // Do not mistake the still-mounted `/permissions/new` URL for the created
    // request: wait for the real generated id before capturing it.
    await expect(page).toHaveURL(/\/permissions\/(?!new$)[a-z0-9-]+$/);
    const submittedId = new URL(page.url()).pathname.split("/").pop();
    expect(submittedId).toBeTruthy();

    await page.goto(`/permissions/${submittedId}`);
    await expect(
      page.getByRole("heading", { name: "Menunggu tinjauan" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Batalkan pengajuan" }).click();
    await page.getByRole("button", { name: "Ya, batalkan" }).click();
    await expect(page).toHaveURL(/\/permissions$/);

    await page.goto(`/permissions/${submittedId}`);
    await expect(
      page.getByRole("heading", { name: "Pengajuan dibatalkan" })
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("admin reports dynamic range (DEF-001), member filters & card exports (DEF-002/006), meeting/attendance persistence, and invalid dynamic IDs (DEF-003)", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, "raka@flexbox.id", "admin12345");
    await expect(page).toHaveURL(/\/admin\/dashboard$/);

    // Fixed WIB clock for seeded meetings. Last 28 days start on 20 Nov.
    await page.clock.setFixedTime(new Date("2026-12-17T10:00:00+07:00"));
    // 1. DEF-001: /admin/reports range cycle updates KPI cards & bar chart dynamically
    await page.goto("/admin/reports");
    await expect(
      page.getByRole("heading", { name: "Laporan kehadiran" })
    ).toBeVisible();
    const bars4w = await page
      .locator("[role='img']")
      .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    expect(bars4w).toHaveLength(5);
    await expect(page.getByText("5", { exact: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "8 minggu terakhir" }).click();
    await expect(
      page.getByRole("button", { name: /8 minggu terakhir/i })
    ).toHaveAttribute("aria-pressed", "true");
    const bars8w = await page
      .locator("[role='img']")
      .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    expect(bars8w).toHaveLength(7);

    await page.getByRole("button", { name: "Semua periode" }).click();
    await expect(
      page.getByRole("button", { name: /Semua periode/i })
    ).toHaveAttribute("aria-pressed", "true");
    const barsAll = await page
      .locator("[role='img']")
      .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    expect(barsAll.map((l) => l?.split(":")[0])).toEqual(["Nov", "Des"]);

    // /admin/reports/members shows all 26+ members, not truncated to 12
    await page.getByRole("link", { name: "Per anggota" }).click();
    await expect(page).toHaveURL(/\/admin\/reports\/members$/);
    expect(await page.locator("tbody tr").count()).toBeGreaterThanOrEqual(25);

    // 2. DEF-006 & DEF-002 & Member Management CRUD + Avatar + Card Dialog
    await page.goto("/admin/members");
    await page.getByRole("button", { name: "Ditangguhkan" }).click();
    await expect(page.getByText("Intan Sari")).toBeVisible();
    await expect(page.getByRole("button", { name: /Lihat seluruh/i })).toHaveCount(0);

    await page.getByRole("button", { name: "Diundang" }).click();
    await expect(page.getByText("Dimas Prakoso")).toBeVisible();
    await expect(page.getByRole("button", { name: /Lihat seluruh/i })).toHaveCount(0);

    await page.getByRole("button", { name: "Aktif" }).click();
    await expect(page.getByRole("button", { name: /Lihat seluruh 24 anggota/i })).toBeVisible();
    await page.getByRole("button", { name: "Semua" }).click();

    // Search filter + clear
    await page.getByLabel("Cari anggota").fill("tidakada-xyz");
    await expect(
      page.getByText("Tidak ada anggota yang cocok dengan pencarian.")
    ).toBeVisible();
    await page.getByLabel("Cari anggota").fill("Nara");
    await expect(page.getByText("Nara Putri")).toBeVisible();
    await page.getByLabel("Cari anggota").fill("");

    // Member Identity Card dialog + PDF export
    await page
      .getByRole("button", { name: "Lihat kartu identitas Nara Putri" })
      .click();
    const idDialog = page.getByRole("dialog", {
      name: /Kartu Identitas — Nara Putri/,
    });
    await expect(idDialog).toBeVisible();
    const [idPdf] = await Promise.all([
      page.waitForEvent("download"),
      idDialog.getByRole("button", { name: "PDF" }).click(),
    ]);
    expect(idPdf.suggestedFilename()).toBe("kartu-anggota-nara-putri.pdf");
    await idDialog.getByRole("button", { name: "Tutup" }).click();

    // Invite member shows "Belum aktif" + activation link (DEF-002)
    await page.getByRole("link", { name: "Buat akun anggota" }).click();
    await page.getByLabel("Nama lengkap").fill("BintangQA");
    await page.getByLabel("Email").fill("bintang.qa@flexbox.local");
    await page.getByLabel("Kode anggota").fill("FB-901");
    await page.getByRole("button", { name: "Simpan anggota" }).click();
    await expect(
      page.getByRole("heading", { name: "Aktivasi dikirim" })
    ).toBeVisible();
    await expect(page.getByText("Belum aktif", { exact: true })).toBeVisible();
    await expect(page.getByText(/Bisa login langsung/)).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Buka tautan aktivasi" })
    ).toBeVisible();

    // Direct member shows "Akun anggota aktif" + "Aktif"
    await page.goto("/admin/members/new");
    await page.getByLabel("Nama lengkap").fill("Citra Direct");
    await page.getByLabel("Email").fill("citra.direct@flexbox.local");
    await page.getByLabel("Kode anggota").fill("FB-902");
    await page.getByLabel("Aktifkan langsung").check();
    await page.getByLabel("Kata sandi awal").fill("RahasiaUji123");
    await page.getByRole("button", { name: "Simpan anggota" }).click();
    await expect(
      page.getByRole("heading", { name: "Akun anggota aktif" })
    ).toBeVisible();
    await expect(page.getByText("Aktif", { exact: true })).toBeVisible();

    // Member Detail: edit, upload PNG avatar + remove, reset password modal cancel & confirm
    await page.goto("/admin/members/usr-nara");
    await page.getByLabel("Nama lengkap").fill("Nara Putri QA");
    await page.getByRole("button", { name: "Simpan perubahan" }).click();
    await expect(page).toHaveURL(/\/admin\/members$/);
    await page.reload();
    await expect(page.getByText("Nara Putri QA")).toBeVisible();

    await page.goto("/admin/members/usr-nara");
    await page.locator('input[type="file"]').setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByAltText("Foto avatar Nara Putri QA")).toBeVisible();
    await page.getByRole("button", { name: "Hapus foto" }).click();
    await expect(page.getByAltText("Foto avatar Nara Putri QA")).toHaveCount(0);

    await page.locator("#reset-member-password").fill("ResetBaru123");
    await page.locator("#reset-member-password-confirm").fill("ResetBaru123");
    await page.getByRole("button", { name: "Reset kata sandi" }).click();
    const resetDialog = page.getByRole("dialog", {
      name: /Reset kata sandi anggota/,
    });
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByRole("button", { name: "Batal" }).click();
    await expect(resetDialog).toHaveCount(0);

    await page.getByRole("button", { name: "Reset kata sandi" }).click();
    await resetDialog.getByRole("button", { name: "Ya, reset" }).click();
    await expect(page.getByText("Kata sandi direset")).toBeVisible();

    // 3. Create one-time meeting + roster picker + QR PDF download + Logs keyboard
    await page.goto("/admin/meetings/new");
    await page.getByLabel("Nama pertemuan").fill("AB");
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(
      page.getByText("Nama pertemuan wajib diisi (minimal 3 karakter).")
    ).toBeVisible();

    await page.getByLabel("Nama pertemuan").fill("QA Verification Sync");
    await page.locator("#mtg-start").fill("09:00");
    await page.locator("#mtg-end").fill("10:00");
    await page.locator("#mtg-open").fill("08:55");
    await page.locator("#mtg-late").fill("09:10");
    await page.locator("#mtg-close").fill("09:20");
    await page.getByRole("checkbox", { name: /Nara Putri/ }).check();
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();
    await expect(page).toHaveURL(/\/admin\/meetings$/);
    await page.reload();
    await expect(page.getByText("QA Verification Sync").first()).toBeVisible();

    // Filter recurring meetings
    await page.getByRole("button", { name: "Seri berulang" }).click();
    await expect(page.getByText("QA Verification Sync")).toHaveCount(0);
    await page.getByRole("button", { name: "Semua jadwal" }).click();

    // QR Export Downloads on /admin/attendance + Close modal Escape cancel
    await page.goto("/admin/attendance");
    const [qrPng] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Unduh QR sebagai PNG" }).click(),
    ]);
    expect(qrPng.suggestedFilename()).toMatch(/\.png$/);
    const [qrPdf] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Unduh QR sebagai PDF" }).click(),
    ]);
    expect(qrPdf.suggestedFilename()).toMatch(/\.pdf$/);

    await page.getByRole("button", { name: "Buat token" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Buat token baru" }).click();
    await expect(page.getByTestId("admin-backup-token")).toBeVisible();
    await page.getByRole("button", { name: "Sembunyikan" }).click();
    await expect(page.getByTestId("admin-backup-token")).toHaveCount(0);
    await page.getByRole("button", { name: "Tutup absensi" }).click();
    const closeModal = page.getByRole("dialog", {
      name: "Tutup absensi sekarang?",
    });
    await expect(closeModal).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(closeModal).toHaveCount(0);
    await expect(page.getByText("Absensi dibuka")).toBeVisible();

    // Audit Logs keyboard selection
    await page.goto("/admin/records/logs");
    const firstRow = page.locator("tbody tr").first();
    await firstRow.focus();
    await firstRow.press("Enter");
    await expect(firstRow).toHaveAttribute("aria-selected", "true");

    // Settings surface is removed; configuration now uses internal defaults.
    const settingsRoute = await page.goto("/admin/settings");
    expect(settingsRoute?.status()).toBe(404);
    const settingsApi = await page.request.put("/api/admin/settings", {
      data: { backupTokenLength: 10 },
    });
    expect(settingsApi.status()).toBe(404);

    // 4. DEF-003: Invalid dynamic route IDs must NEVER fall back to real records
    await page.goto("/admin/records/tidak-ada-999/correct");
    await expect(
      page.getByText("Catatan kehadiran tidak ditemukan.")
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke rekap" })
    ).toBeVisible();

    await page.goto("/admin/meetings/tidak-ada-999/participants");
    await expect(page.getByText("Pertemuan tidak ditemukan.")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke jadwal" })
    ).toBeVisible();

    await page.goto("/admin/permissions/tidak-ada-999");
    await expect(
      page.getByText("Pengajuan izin tidak ditemukan.")
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke pengajuan" })
    ).toBeVisible();

    await page.goto("/admin/members/tidak-ada-999");
    await expect(page.getByText("Anggota tidak ditemukan.")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke daftar anggota" })
    ).toBeVisible();

    const unexpectedConsoleErrors = consoleErrors.filter(
      (message) => !message.includes("status of 404")
    );
    expect(unexpectedConsoleErrors).toEqual([]);
  });

  test("member invalid dynamic permission ID returns not-found recovery card", async ({
    page,
  }) => {
    await loginAs(page, "nara@example.com", "flexbox2026");
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/permissions/tidak-ada-999");
    await expect(
      page.getByText("Pengajuan izin tidak ditemukan.")
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke riwayat izin" })
    ).toBeVisible();

    await page.goto("/permissions/submitted?id=tidak-ada-999");
    await expect(
      page.getByText("Pengajuan izin tidak ditemukan.")
    ).toBeVisible();
  });
});
