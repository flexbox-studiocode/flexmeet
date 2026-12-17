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
  const submit = page.getByRole("button", { name: "Masuk", exact: true });
  await expect(submit).toBeEnabled();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /kata sandi/i }).fill(password);
  await submit.click();
}

async function authHeaders(
  page: import("@playwright/test").Page
): Promise<Record<string, string>> {
  const token = await page.evaluate(() =>
    sessionStorage.getItem("flexmeet_bearer_token_v1")
  );
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function futureDateIso(daysAhead = 1): string {
  return jakartaTodayIso(new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000));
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
    const tomorrow = futureDateIso(1);
    await page.goto("/admin/meetings/new");

    const dateInput = page.locator("#mtg-date");
    await expect(dateInput).toHaveValue(jakartaTodayIso());
    await expect(dateInput).toHaveAttribute("min", jakartaTodayIso());

    await page.locator("#mtg-title").fill(title);
    await dateInput.fill(tomorrow);
    await page.locator("#mtg-start").fill("09:00");
    await page.locator("#mtg-end").fill("10:00");
    await page.locator("#mtg-open").fill("08:55");
    await page.locator("#mtg-late").fill("09:10");
    await page.locator("#mtg-close").fill("09:20");
    await page.getByRole("button", { name: "Pilih semua hasil pencarian" }).click();
    await page.getByRole("button", { name: "Simpan pertemuan" }).click();

    await expect(page).toHaveURL(/\/admin\/meetings$/);
    await expect(page.getByText(title).first()).toBeVisible();

    const headers = await authHeaders(page);
    const snapshot = await (
      await page.request.get("/api/bootstrap", { headers })
    ).json();
    const created = snapshot.meetings.find(
      (m: { title: string }) => m.title === title
    );
    expect(created).toBeTruthy();
    expect(created.startsAt).toBe(
      new Date(`${tomorrow}T09:00:00+07:00`).toISOString()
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
    const headers = await authHeaders(page);
    const snapshot = await (
      await page.request.get("/api/bootstrap", { headers })
    ).json();
    const member = snapshot.users.find(
      (u: { role: string }) => u.role === "member"
    );
    const res = await page.request.post("/api/admin/meetings", {
      headers,
      data: meetingPayload(`Rapat Lampau ${Date.now()}`, yesterday, {
        participantIds: member ? [member.id] : [],
      }),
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
    const headers = await authHeaders(page);
    const snapshot = await (
      await page.request.get("/api/bootstrap", { headers })
    ).json();
    const member = snapshot.users.find(
      (u: { role: string }) => u.role === "member"
    );
    expect(member).toBeTruthy();

    const tomorrow = futureDateIso(1);
    const bad = await page.request.post("/api/admin/meeting-series", {
      headers,
      data: {
        title: "Seri Salah",
        frequency: "weekly",
        interval: 1,
        startDate: tomorrow,
        endDate: jakartaTodayIso(new Date(Date.now() - 24 * 60 * 60 * 1000)),
        startTime: "09:00",
        endTime: "10:00",
        checkinOpenTime: "08:55",
        checkinCloseTime: "09:20",
        lateAfterTime: "09:10",
        countsForStreak: true,
        participantIds: [member.id],
      },
    });
    expect(bad.status()).toBe(422);
    expect((await bad.json()).code).toBe("INVALID_DATE_RANGE");

    const title = `Seri Regresi ${Date.now()}`;
    const ok = await page.request.post("/api/admin/meeting-series", {
      headers,
      data: {
        title,
        frequency: "weekly",
        interval: 1,
        startDate: tomorrow,
        endDate: tomorrow,
        startTime: "09:00",
        endTime: "10:00",
        checkinOpenTime: "08:55",
        checkinCloseTime: "09:20",
        lateAfterTime: "09:10",
        countsForStreak: true,
        participantIds: [member.id],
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
      data: meetingPayload(`Tamu ${Date.now()}`, futureDateIso(1)),
    });
    expect(guestRes.status()).toBe(401);
    await guest.close();

    await signIn(page, memberEmail!, memberPassword!);
    await expect(page).toHaveURL(/\/dashboard/);
    const memberRes = await page.request.post("/api/admin/meetings", {
      headers: await authHeaders(page),
      data: meetingPayload(`Anggota ${Date.now()}`, futureDateIso(1)),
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

    const headers = await authHeaders(page);
    await page.getByRole("button", { name: "Keluar dari akun admin" }).click();
    await expect(page).toHaveURL(/\/login/);

    // The revoked bearer token must no longer authenticate protected routes.
    const bootstrap = await page.request.get("/api/bootstrap", { headers });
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

    const bootstrapRes = await page.request.get("/api/bootstrap", {
      headers: await authHeaders(page),
    });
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

    const headers = await authHeaders(page);
    const snapshot = await (
      await page.request.get("/api/bootstrap", { headers })
    ).json();
    const member = snapshot.users.find(
      (u: { role: string }) => u.role === "member"
    );
    expect(member).toBeTruthy();

    const title = `Duplikat Peserta ${Date.now()}`;
    const res = await page.request.post("/api/admin/meetings", {
      headers,
      data: meetingPayload(title, futureDateIso(1), {
        participantIds: [member.id, member.id, member.id],
      }),
    });
    expect(res.status()).toBe(201);

    const after = await (
      await page.request.get("/api/bootstrap", { headers })
    ).json();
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

    const adminHeaders = await authHeaders(page);
    const snapshot = await (
      await page.request.get("/api/bootstrap", { headers: adminHeaders })
    ).json();
    const member = snapshot.users.find(
      (u: { email: string }) => u.email === memberEmail
    );
    expect(member).toBeTruthy();

    const today = jakartaTodayIso();
    const title = `Rotasi QR ${Date.now()}`;
    const created = await (
      await page.request.post("/api/admin/meetings", {
        headers: adminHeaders,
        data: meetingPayload(title, today, {
          startTime: "00:05",
          endTime: "23:55",
          checkinOpenTime: "00:01",
          lateAfterTime: "23:45",
          checkinCloseTime: "23:50",
          participantIds: [member.id],
        }),
      })
    ).json();

    const opened = await page.request.post(
      `/api/admin/meetings/${created.id}/session/open`,
      {
        headers: adminHeaders,
        data: {
          checkinOpensAt: `${today}T00:01:00+07:00`,
          checkinClosesAt: `${today}T23:50:00+07:00`,
          lateAfter: `${today}T23:45:00+07:00`,
          qrExpiresAt: `${today}T23:50:00+07:00`,
        },
      }
    );
    expect(opened.status()).toBe(200);
    const firstSession = await opened.json();

    const firstToken = await (
      await page.request.post(
        `/api/admin/meetings/${created.id}/session/token`,
        { headers: adminHeaders }
      )
    ).json();
    expect(firstToken.backupToken).toMatch(/^\d{6,12}$/);

    const rotated = await (
      await page.request.post(
        `/api/admin/meetings/${created.id}/session/qr/regenerate`,
        { headers: adminHeaders }
      )
    ).json();
    expect(rotated.qrCodeValue).not.toBe(firstSession.qrCodeValue);
    expect(rotated.backupTokenVisible).toBe(false);

    const secondToken = await (
      await page.request.post(
        `/api/admin/meetings/${created.id}/session/token`,
        { headers: adminHeaders }
      )
    ).json();
    expect(secondToken.backupToken).not.toBe(firstToken.backupToken);

    const memberContext = await browser.newContext();
    const memberPage = await memberContext.newPage();
    await signIn(memberPage, memberEmail!, memberPassword!);
    await expect(memberPage).toHaveURL(/\/dashboard/);
    const memberHeaders = await authHeaders(memberPage);

    const oldQr = await memberPage.request.post("/api/attendance/check-in/qr", {
      headers: memberHeaders,
      data: { qrCredential: firstSession.qrCodeValue, meetingId: created.id },
    });
    expect(oldQr.status()).toBeGreaterThanOrEqual(400);

    const oldToken = await memberPage.request.post(
      "/api/attendance/check-in/token",
      {
        headers: memberHeaders,
        data: { token: firstToken.backupToken, meetingId: created.id },
      }
    );
    expect(oldToken.status()).toBeGreaterThanOrEqual(400);

    const newQr = await memberPage.request.post("/api/attendance/check-in/qr", {
      headers: memberHeaders,
      data: { qrCredential: rotated.qrCodeValue, meetingId: created.id },
    });
    expect(newQr.status()).toBe(200);

    await memberContext.close();
  });
});
