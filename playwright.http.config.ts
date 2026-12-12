import { defineConfig, devices } from "@playwright/test";

/**
 * Real-HTTP E2E — separate from the mock suite.
 *
 * Runs against a live Next.js server in real mode (NEXT_PUBLIC_USE_MOCK_API is
 * left to `.env.local`, which is real local HTTP + PostgreSQL). Credentials are
 * supplied via env (see `.docs/LOCAL_TEST_ACCOUNTS.md`); tests skip when absent.
 *
 *   $env:FLEXMEET_ADMIN_EMAIL="..."; $env:FLEXMEET_ADMIN_PASSWORD="..."
 *   $env:FLEXMEET_MEMBER_EMAIL="..."; $env:FLEXMEET_MEMBER_PASSWORD="..."
 *   npm run test:e2e:http
 */
export default defineConfig({
  testDir: "./tests/e2e-http",
  fullyParallel: false,
  retries: 0,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3200",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3200",
    url: "http://127.0.0.1:3200/login",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
