import { expect, test } from "@playwright/test";
import { jakartaTodayIso } from "@/lib/datetime";

/**
 * Real backend smoke journey (HTTP + PostgreSQL), separate from the mock suite.
 * Skips unless credentials are exported. See playwright.http.config.ts.
 */
const adminEmail = process.env.FLEXMEET_ADMIN_EMAIL;
const adminPassword = process.env.FLEXMEET_ADMIN_PASSWORD;
const memberEmail = process.env.FLEXMEET_MEMBER_EMAIL;
const memberPassword = process.env.FLEXMEET_MEMBER_PASSWORD;

const hasCredentials = Boolean(
  adminEmail && adminPassword && memberEmail && memberPassword
);

function meetingPayload(
  title: string,
  date: string,
  overrides: Record<string, unknown> = {}
) {
  return {
    title,
    description: "Regression test",
    date,
    startTime: "09:00",
    endTime: "10:00",
    checkinOpenTime: "08:55",
    checkinCloseTime: "09:20",
    lateAfterTime: "09:10",
    countsForStreak: true,
    participantIds: [],
    ...overrides,
  };
}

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

test.describe("FlexMeet real HTTP runtime (no credentials needed)", () => {
  test("admin dashboard and /admin redirect cleanly instead of returning 404 or 500", async ({
    page,
  }) => {
    // Unauthenticated visits must redirect cleanly to /login with next param,
    // never returning 404 or a bare Internal Server Error.
    const res = await page.goto("/admin/dashboard");
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fdashboard/);
    await expect(page.getByText("Internal Server Error")).toHaveCount(0);

    const adminRes = await page.goto("/admin");
    expect(adminRes?.status()).toBe(200);
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fdashboard/);

    const permRes = await page.goto("/admin/permissions");
    expect(permRes?.status()).toBe(200);
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fpermissions/);
  });

  test("nonexistent route returns 404", async ({ page }) => {
    const res = await page.goto("/rute-tidak-ada-sama-sekali");
    expect(res?.status()).toBe(404);
  });

  test("bootstrap returns 401 JSON for a guest", async ({ request }) => {
    const res = await request.get("/api/bootstrap");
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.code).toBe("UNAUTHORIZED");
  });

  test("login page loads", async ({ page }) => {
    const res = await page.goto("/login");
    expect(res?.status()).toBe(200);
  });
});

test.describe("FlexMeet real HTTP backend", () => {
  test.skip(
    !hasCredentials,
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

test.describe("Meeting creation and WIB calendar (real HTTP)", () => {
  test.skip(
    !hasCredentials,
    "Set FLEXMEET_ADMIN_*/FLEXMEET_MEMBER_* to run the real HTTP suite."
  );

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, adminEmail!, adminPassword!);
    await expect(page).toHaveURL(/\/admin\/dashboard/);
  });

  test("default date is today in Asia/Jakarta and the meeting persists", async ({
    page,
  }) => {
    const title = `Rapat Regresi ${Date.now()}`;
    await page.goto("/admin/meetings/new");

    const dateInput = page.locator("#mtg-date");
    await expect(dateInput).toHaveValue(jakartaTodayIso());
    await expect(dateInput).toHaveAttribute("min", jakartaTodayIso());

    await page.locator("#mtg-title").fill(title);
    await page.locator("#mtg-start").fill("09:00");
    await page.locator("#mtg-end").fill("10:00");
    await page.locator("#mtg-open").fill("08:55");
    await page.locator("#mtg-late").fill("09:10");
    await page.locator("#mtg-close").fill("09:20");
    await page.getByRole("button", { name: "Pilih semua hasil pencarian" }).click();
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();

    await expect(page).toHaveURL(/\/admin\/meetings$/);
    await expect(page.getByText(title).first()).toBeVisible();

    const snapshot = await (await page.request.get("/api/bootstrap")).json();
    const created = snapshot.meetings.find(
      (m: { title: string }) => m.title === title
    );
    expect(created).toBeTruthy();
    expect(created.startsAt).toBe(
      new Date(`${jakartaTodayIso()}T09:00:00+07:00`).toISOString()
    );
    expect(created.status).toBe("scheduled");
    expect(snapshot.attendanceSessions.some(
      (s: { meetingId: string }) => s.meetingId === created.id
    )).toBe(true);
  });

  test("past date is rejected by the API with PAST_DATE_NOT_ALLOWED", async ({
    page,
  }) => {
    const yesterday = jakartaTodayIso(new Date(Date.now() - 24 * 60 * 60 * 1000));
    const res = await page.request.post("/api/admin/meetings", {
      data: meetingPayload(`Rapat Lampau ${Date.now()}`, yesterday),
    });
    expect(res.status()).toBe(422);
    expect((await res.json()).code).toBe("PAST_DATE_NOT_ALLOWED");
  });

  test("past date is blocked in the form without a request", async ({ page }) => {
    await page.goto("/admin/meetings/new");
    const yesterday = jakartaTodayIso(new Date(Date.now() - 24 * 60 * 60 * 1000));
    await page.locator("#mtg-title").fill(`Form Lampau ${Date.now()}`);
    await page.locator("#mtg-date").fill(yesterday);

    const requests: string[] = [];
    page.on("request", (req) => {
      if (req.url().endsWith("/api/admin/meetings")) requests.push(req.url());
    });
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();

    await expect(
      page.getByText("Tanggal pertemuan tidak boleh di masa lampau.")
    ).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/meetings\/new/);
    expect(requests).toHaveLength(0);
  });

  test("recurring series is created and end-before-start is rejected", async ({
    page,
  }) => {
    const today = jakartaTodayIso();
    const bad = await page.request.post("/api/admin/meeting-series", {
      data: {
        title: "Seri Salah",
        frequency: "weekly",
        interval: 1,
        startDate: today,
        endDate: jakartaTodayIso(new Date(Date.now() - 24 * 60 * 60 * 1000)),
        startTime: "09:00",
        endTime: "10:00",
        checkinOpenTime: "08:55",
        checkinCloseTime: "09:20",
        lateAfterTime: "09:10",
        countsForStreak: true,
        participantIds: [],
      },
    });
    expect(bad.status()).toBe(422);
    expect((await bad.json()).code).toBe("INVALID_DATE_RANGE");

    const title = `Seri Regresi ${Date.now()}`;
    const ok = await page.request.post("/api/admin/meeting-series", {
      data: {
        title,
        frequency: "weekly",
        interval: 1,
        startDate: today,
        endDate: today,
        startTime: "09:00",
        endTime: "10:00",
        checkinOpenTime: "08:55",
        checkinCloseTime: "09:20",
        lateAfterTime: "09:10",
        countsForStreak: true,
        participantIds: [],
      },
    });
    expect(ok.status()).toBe(201);
    const created = await ok.json();
    expect(created.meetings).toHaveLength(1);
    expect(created.series.recurrenceRule.frequency).toBe("weekly");
  });
});

test.describe("Meeting authorization (real HTTP)", () => {
  test.skip(
    !hasCredentials,
    "Set FLEXMEET_ADMIN_*/FLEXMEET_MEMBER_* to run the real HTTP suite."
  );

  test("guest gets 401 and member gets 403", async ({ page, browser }) => {
    const guest = await browser.newContext();
    const guestRes = await guest.request.post("/api/admin/meetings", {
      data: meetingPayload(`Tamu ${Date.now()}`, jakartaTodayIso()),
    });
    expect(guestRes.status()).toBe(401);
    await guest.close();

    await signIn(page, memberEmail!, memberPassword!);
    await expect(page).toHaveURL(/\/dashboard/);
    const memberRes = await page.request.post("/api/admin/meetings", {
      data: meetingPayload(`Anggota ${Date.now()}`, jakartaTodayIso()),
    });
    expect(memberRes.status()).toBe(403);
    expect((await memberRes.json()).code).toBe("FORBIDDEN");
  });
});


test.describe("Session lifecycle regressions (real HTTP)", () => {
  test.skip(
    !hasCredentials,
    "Set FLEXMEET_ADMIN_*/FLEXMEET_MEMBER_* to run the real HTTP suite."
  );

  test("sign-out revokes the session and leaves the app on the login page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, adminEmail!, adminPassword!);
    await expect(page).toHaveURL(/\/admin\/dashboard/);

    const res = await page.request.post("/api/auth/sign-out");
    expect(res.status()).toBe(200);

    // The cookie must be gone: a protected call is unauthenticated again.
    const bootstrap = await page.request.get("/api/bootstrap");
    expect(bootstrap.status()).toBe(401);

    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("member visiting /admin/permissions sees access denied and receives least-privilege bootstrap", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, memberEmail!, memberPassword!);
    await expect(page).toHaveURL(/\/dashboard/);

    const bootstrapRes = await page.request.get("/api/bootstrap");
    expect(bootstrapRes.status()).toBe(200);
    const snapshot = await bootstrapRes.json();
    expect(snapshot.users).toHaveLength(1);
    expect(snapshot.users[0].email).toBe(memberEmail);
    expect(snapshot.series).toEqual([]);

    await page.goto("/admin/permissions");
    await expect(
      page.getByRole("heading", { name: "Akses ditolak" })
    ).toBeVisible();
    await expect(
      page.getByText("Mengalihkan ke halaman masuk")
    ).toHaveCount(0);
  });

  test("repeated participant ids are accepted once, not a 500", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, adminEmail!, adminPassword!);
    await expect(page).toHaveURL(/\/admin\/dashboard/);

    const snapshot = await (await page.request.get("/api/bootstrap")).json();
    const member = snapshot.users.find(
      (u: { role: string }) => u.role === "member"
    );
    expect(member).toBeTruthy();

    const title = `Duplikat Peserta ${Date.now()}`;
    const res = await page.request.post("/api/admin/meetings", {
      data: meetingPayload(title, jakartaTodayIso(), {
        participantIds: [member.id, member.id, member.id],
      }),
    });
    expect(res.status()).toBe(201);

    const after = await (await page.request.get("/api/bootstrap")).json();
    const created = after.meetings.find(
      (m: { title: string }) => m.title === title
    );
    expect(created).toBeTruthy();
    expect(created.participantIds).toEqual([member.id]);
  });

  test("regenerating the QR rotates the backup token and revokes both old codes", async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, adminEmail!, adminPassword!);
    await expect(page).toHaveURL(/\/admin\/dashboard/);

    const snapshot = await (await page.request.get("/api/bootstrap")).json();
    const member = snapshot.users.find(
      (u: { email: string }) => u.email === memberEmail
    );
    expect(member).toBeTruthy();

    const title = `Rotasi QR ${Date.now()}`;
    const created = await (
      await page.request.post("/api/admin/meetings", {
        data: meetingPayload(title, jakartaTodayIso(), {
          participantIds: [member.id],
        }),
      })
    ).json();

    const now = Date.now();
    const opened = await page.request.post(
      `/api/admin/meetings/${created.id}/session/open`,
      {
        data: {
          checkinOpensAt: new Date(now - 5 * 60_000).toISOString(),
          checkinClosesAt: new Date(now + 30 * 60_000).toISOString(),
          lateAfter: new Date(now + 10 * 60_000).toISOString(),
          qrExpiresAt: new Date(now + 20 * 60_000).toISOString(),
        },
      }
    );
    expect(opened.status()).toBe(200);
    const firstSession = await opened.json();

    const firstToken = await (
      await page.request.post(
        `/api/admin/meetings/${created.id}/session/token`
      )
    ).json();
    expect(firstToken.backupToken).toMatch(/^\d{6,12}$/);

    const rotated = await (
      await page.request.post(
        `/api/admin/meetings/${created.id}/session/qr/regenerate`
      )
    ).json();
    expect(rotated.qrCodeValue).not.toBe(firstSession.qrCodeValue);
    expect(rotated.backupTokenVisible).toBe(false);

    const secondToken = await (
      await page.request.post(
        `/api/admin/meetings/${created.id}/session/token`
      )
    ).json();
    expect(secondToken.backupToken).not.toBe(firstToken.backupToken);

    const memberContext = await browser.newContext();
    const memberPage = await memberContext.newPage();
    await signIn(memberPage, memberEmail!, memberPassword!);
    await expect(memberPage).toHaveURL(/\/dashboard/);

    const oldQr = await memberPage.request.post("/api/attendance/check-in/qr", {
      data: { qrCredential: firstSession.qrCodeValue, meetingId: created.id },
    });
    expect(oldQr.status()).toBeGreaterThanOrEqual(400);

    const oldToken = await memberPage.request.post(
      "/api/attendance/check-in/token",
      { data: { token: firstToken.backupToken, meetingId: created.id } }
    );
    expect(oldToken.status()).toBeGreaterThanOrEqual(400);

    const newQr = await memberPage.request.post("/api/attendance/check-in/qr", {
      data: { qrCredential: rotated.qrCodeValue, meetingId: created.id },
    });
    expect(newQr.status()).toBe(200);

    await memberContext.close();
  });
});
