import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { hashPassword, verifyPassword } from "better-auth/crypto";

/**
 * Real-Postgres integration tests.
 *
 * They run only when MIGRATION_DATABASE_URL (or DATABASE_URL) points at a
 * FlexMeet database that already has the versioned migrations applied:
 *
 *     npm run db:migrate && npm run test
 *
 * Without a configured database the whole suite is skipped, so `npm test`
 * stays green on a machine with no Postgres.
 */
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const suite = url ? describe : describe.skip;

suite("Postgres integration", () => {
  const sql = postgres(url as string, { max: 2, prepare: false, onnotice: () => {} });
  const userId = randomUUID();
  const email = `integration-${userId}@example.test`;

  beforeAll(async () => {
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${userId}, 'Integration User', ${email}, true, 'member', false)
    `;
    await sql`
      INSERT INTO member_profiles ("user_id", "member_code", "account_status")
      VALUES (${userId}, ${"IT-" + userId.slice(0, 8)}, 'active')
    `;
  });

  afterAll(async () => {
    // Cascade removes the profile and any related rows.
    await sql`DELETE FROM "user" WHERE id = ${userId}`;
    await sql.end({ timeout: 5 });
  });

  it("persists and reads a member profile with an active status", async () => {
    const [row] = await sql`
      SELECT u.email, p.account_status, p.member_code
        FROM "user" u
        JOIN member_profiles p ON p.user_id = u.id
       WHERE u.id = ${userId}
    `;
    expect(row.email).toEqual(email);
    expect(row.account_status).toEqual("active");
  });

  it("enforces the unique email constraint", async () => {
    await expect(
      sql`
        INSERT INTO "user" (id, name, email, "email_verified", role, banned)
        VALUES (${randomUUID()}, 'Dupe', ${email}, true, 'member', false)
      `
    ).rejects.toThrow(/duplicate key|unique/i);
  });

  it("rejects a negative streak via CHECK constraint", async () => {
    await expect(
      sql`
        INSERT INTO member_streaks (user_id, current_streak, longest_streak)
        VALUES (${userId}, -1, 0)
      `
    ).rejects.toThrow(/check|streak/i);
  });

  it("stores and verifies a Better Auth password hash", async () => {
    const hash = await hashPassword("correct horse battery staple");
    await sql`
      INSERT INTO account (id, "account_id", "provider_id", "user_id", password)
      VALUES (${randomUUID()}, ${userId}, 'credential', ${userId}, ${hash})
    `;
    const [account] = await sql`
      SELECT password FROM account WHERE "user_id" = ${userId} AND "provider_id" = 'credential'
    `;
    expect(await verifyPassword({ hash: account.password, password: "correct horse battery staple" })).toBe(
      true
    );
    expect(await verifyPassword({ hash: account.password, password: "wrong" })).toBe(false);
  });

  it("defaults system settings to the WIB timezone", async () => {
    await sql`INSERT INTO system_settings (id) VALUES ('integration-default') ON CONFLICT DO NOTHING`;
    const [row] = await sql`SELECT timezone FROM system_settings WHERE id = 'integration-default'`;
    expect(row.timezone).toEqual("Asia/Jakarta (WIB)");
    await sql`DELETE FROM system_settings WHERE id = 'integration-default'`;
  });
});
