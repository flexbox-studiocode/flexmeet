import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /kata sandi/i }).fill(password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test("QR from the admin screen checks in through a delayed camera frame and stops the stream", async ({ page, context }) => {
  const admin = await context.newPage();
  await signIn(admin, "raka@flexbox.id", "admin12345");
  await admin.goto("/admin/attendance");
  const code = admin.getByLabel("Kode QR Absensi");
  await expect(code.locator("svg")).toBeVisible();
  const png = await code.screenshot();
  await admin.close();

  await page.setViewportSize({ width: 320, height: 700 });
  await signIn(page, "nara@example.com", "flexbox2026");
  await page.goto("/scan");
  await expect(page.getByRole("heading", { name: "Pindai kode QR" })).toBeVisible();
  await page.evaluate((base64) => {
    // Only replace the physical camera. Native video playback, JS decoding,
    // provider mutation, receipt and stream cleanup are real browser code.
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        async getUserMedia() {
          const image = new Image();
          image.src = "data:image/png;base64," + base64;
          await image.decode();
          const stream = canvas.captureStream(15);
          const track = stream.getVideoTracks()[0];
          Object.assign(window, { testCameraTrack: track });
          setTimeout(() => ctx.drawImage(image, 200, 120, 240, 240), 900);
          return stream;
        },
      },
    });
  }, png.toString("base64"));
  await page.getByRole("button", { name: "Aktifkan kamera" }).click();
  await expect(page.getByRole("heading", { name: "Posisikan kode QR" })).toBeVisible();
  await expect(page).toHaveURL(/\/checkin\/success\?method=qr&recordId=/);
  await expect(page.getByRole("heading", { name: "Check-in berhasil" })).toBeVisible();
  expect(await page.evaluate(() => (
    window as Window & { testCameraTrack?: MediaStreamTrack }
  ).testCameraTrack?.readyState)).toBe("ended");
  await page.goto("/token");
  await expect(page.getByRole("heading", { name: "Sudah check-in" })).toBeVisible();
});
