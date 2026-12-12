import { expect, test } from "@playwright/test";

test.describe("FlexMeet — End-to-End Member & Admin Journeys + Responsive Audit", () => {
  test("Member end-to-end journey: login, QR check-in, duplicate guard, token expired, recap, streak, permissions, profile", async ({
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

    // Navigate to Scan QR -> activate camera -> simulate scan -> success
    await page.getByRole("link", { name: "Scan QR" }).click();
    await expect(page).toHaveURL(/\/scan/);
    await expect(page.getByRole("heading", { name: "Pindai kode QR" })).toBeVisible();

    await page.getByRole("button", { name: "Aktifkan kamera" }).click();
    await expect(page.getByRole("heading", { name: "Posisikan kode QR" })).toBeVisible();

    await page.getByRole("button", { name: "Simulasikan pemindaian" }).click();
    await expect(page).toHaveURL(/\/checkin\/success/);
    await expect(page.getByRole("heading", { name: "Check-in berhasil" })).toBeVisible();
    await expect(page.getByText("Streak bertambah menjadi 5")).toBeVisible();

    // Re-visiting Scan QR must show duplicate prevention ("Sudah check-in")
    await page.goto("/scan");
    await expect(page.getByRole("heading", { name: "Sudah check-in" })).toBeVisible();

    // Verify edge-case scan screens
    await page.goto("/scan?state=camera-denied");
    await expect(page.getByRole("heading", { name: "Kamera tidak diizinkan" })).toBeVisible();
    await page.goto("/scan?state=closed");
    await expect(page.getByRole("heading", { name: "Absensi ditutup" })).toBeVisible();
    await page.goto("/scan?state=restricted");
    await expect(page.getByRole("heading", { name: "Akses check-in terbatas" })).toBeVisible();

    // Verify Token & Expired Token state
    await page.goto("/token");
    await expect(page.getByRole("heading", { name: "Check-in pakai token" })).toBeVisible();
    await page.getByRole("button", { name: "Lihat kondisi token kedaluwarsa" }).click();
    await expect(page.getByText("Token ini sudah kedaluwarsa")).toBeVisible();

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

    await expect(page).toHaveURL(/\/permissions\/submitted/);
    await expect(page.getByRole("heading", { name: "Pengajuan terkirim" })).toBeVisible();

    // Detail izin
    await page.goto("/permissions/lr-nara-nov21");
    await expect(page.getByRole("heading", { name: "Izin disetujui" })).toBeVisible();

    // Profile & Change Password
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Akun saya" })).toBeVisible();
    await page.getByRole("link", { name: "Ubah kata sandi" }).click();
    await expect(page).toHaveURL(/\/profile\/password/);

    await page.getByLabel("Kata sandi saat ini", { exact: true }).fill("oldpassword");
    await page.getByLabel("Kata sandi baru", { exact: true }).fill("newpassword123");
    await page.getByLabel("Ulangi kata sandi baru", { exact: true }).fill("newpassword123");
    await page.getByRole("button", { name: "Simpan kata sandi" }).click();
    await expect(page).toHaveURL(/\/profile/);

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
    await page.getByRole("button", { name: "Masuk", exact: true }).click();

    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await expect(page.getByRole("heading", { name: "Dashboard admin" })).toBeVisible();

    // Meetings -> Recurring series -> Preview -> Save
    await page.getByRole("link", { name: "Pertemuan", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/meetings/);

    await page.getByRole("link", { name: "Buat pertemuan" }).click();
    await expect(page).toHaveURL(/\/admin\/meetings\/new/);
    await page.getByRole("button", { name: "Berulang" }).click();
    await expect(page.getByRole("heading", { name: "Buat seri berulang" })).toBeVisible();

    await page.getByRole("button", { name: "Pratinjau jadwal" }).click();
    await expect(page.getByRole("heading", { name: "Pratinjau seri" })).toBeVisible();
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
    await expect(page.getByTestId("admin-backup-token")).toBeVisible();
    await page.getByRole("button", { name: "Perbarui QR" }).click();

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
    await page.getByLabel("Kode anggota (opsional)").fill("FB-025");
    await page.getByRole("button", { name: "Buat & kirim aktivasi" }).click();
    await expect(page.getByRole("heading", { name: "Aktivasi dikirim" })).toBeVisible();

    // Suspend & reactivate member
    await page.goto("/admin/members/usr-nara");
    await expect(page.getByRole("heading", { name: "Kelola anggota" })).toBeVisible();
    await page.getByRole("button", { name: "Tangguhkan akun" }).click();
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
    await expect(page.getByText("Keputusan tercatat")).toBeVisible();
    await expect(page.getByText("Pengajuan disetujui.")).toBeVisible();

    // Reports & Per-Member Reports
    await page.goto("/admin/reports");
    await expect(page.getByRole("heading", { name: "Laporan kehadiran" })).toBeVisible();
    await page.getByRole("link", { name: "Per anggota" }).click();
    await expect(page.getByRole("heading", { name: "Laporan per anggota" })).toBeVisible();

    // Settings
    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { name: "Pengaturan" })).toBeVisible();
    await page.getByRole("button", { name: "Simpan pengaturan" }).click();

    expect(consoleErrors).toEqual([]);
  });

  test("Responsive zero-overflow check across 360px, 390px, 768px, 1024px, 1440px, 1920px", async ({
    page,
  }) => {
    test.setTimeout(120000);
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
      "/profile",
      "/admin/dashboard",
      "/admin/meetings",
      "/admin/attendance",
      "/admin/members",
      "/admin/records",
      "/admin/permissions",
      "/admin/reports",
      "/admin/settings",
    ];

    for (const vp of viewports) {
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
    }
  });
});
