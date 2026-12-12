import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { hashPassword, verifyPassword } from "better-auth/crypto";

/**
 * Local-only FlexMeet member provisioning.
 *
 * Safety rules:
 *  - refuses to run against a non-local host;
 *  - requires the target database name to be a FlexMeet database;
 *  - never drops/truncates tables or deletes meetings/attendance/leaves;
 *  - idempotent: updates the five target accounts if they already exist.
 *
 * Passwords are read ONLY from environment variables (never argv, never logged):
 *   FLEXMEET_SEED_ADIT_PASSWORD
 *   FLEXMEET_SEED_RAINER_PASSWORD
 *   FLEXMEET_SEED_KIANDRA_PASSWORD
 *   FLEXMEET_SEED_FAKHRI_PASSWORD
 *   FLEXMEET_SEED_BIMA_PASSWORD
 *
 * Run: npm run db:seed:local
 */

config({ path: ".env.local" });
config();

interface TargetAccount {
  email: string;
  name: string;
  role: "admin" | "member";
  memberCode: string | null;
  passwordEnv: string;
}

const TARGETS: TargetAccount[] = [
  { email: "adit@flexboxstudio.site", name: "Adit", role: "admin", memberCode: null, passwordEnv: "FLEXMEET_SEED_ADIT_PASSWORD" },
  { email: "rainer@flexboxstudio.site", name: "Rainer", role: "member", memberCode: "FB-0001", passwordEnv: "FLEXMEET_SEED_RAINER_PASSWORD" },
  { email: "kiandra@flexboxstudio.site", name: "Kiandra", role: "member", memberCode: "FB-0002", passwordEnv: "FLEXMEET_SEED_KIANDRA_PASSWORD" },
  { email: "fakhri@flexboxstudio.site", name: "Fakhri", role: "member", memberCode: "FB-0003", passwordEnv: "FLEXMEET_SEED_FAKHRI_PASSWORD" },
  { email: "bima@flexboxstudio.site", name: "Bima", role: "member", memberCode: "FB-0004", passwordEnv: "FLEXMEET_SEED_BIMA_PASSWORD" },
];

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const ALLOWED_DB_PREFIXES = ["flexmeet"];

function fail(message: string): never {
  console.error(`[seed-local] ${message}`);
  process.exit(1);
}

function parseAndAssertLocal(rawUrl: string | undefined): URL {
  if (!rawUrl) fail("MIGRATION_DATABASE_URL (or DATABASE_URL) is not set. Add it to .env.local.");
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    fail("Database URL is not a valid URL.");
  }
  if (process.env.NODE_ENV === "production") fail("Refusing to seed local accounts with NODE_ENV=production.");
  if (!LOCAL_HOSTS.has(url.hostname)) {
    fail(`Refusing to seed a non-local database host (${url.hostname}). Use 127.0.0.1/localhost only.`);
  }
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!ALLOWED_DB_PREFIXES.some((prefix) => dbName.startsWith(prefix))) {
    fail(`Refusing to seed database "${dbName}": name must start with "flexmeet".`);
  }
  return url;
}

async function main() {
  const url = parseAndAssertLocal(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL);
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ""));

  const passwords = new Map<string, string>();
  for (const target of TARGETS) {
    const value = process.env[target.passwordEnv];
    if (!value || value.length < 12) {
      fail(`${target.passwordEnv} is missing or shorter than 12 characters.`);
    }
    passwords.set(target.email, value);
  }

  const sql = postgres(url.toString(), { max: 1, prepare: false, onnotice: () => {} });
  try {
    const [{ exists }] = await sql`
      SELECT to_regclass('public."user"') IS NOT NULL AS exists
    `;
    if (!exists) fail("FlexMeet schema is missing. Run `npm run db:migrate` first.");

    console.log(`[seed-local] target: ${url.hostname}:${url.port || "5432"}/${dbName}`);

    for (const target of TARGETS) {
      const password = passwords.get(target.email)!;
      const passwordHash = await hashPassword(password);
      const [existing] = await sql`SELECT id FROM "user" WHERE email = ${target.email} LIMIT 1`;
      let userId: string;

      if (existing) {
        userId = existing.id;
        await sql`
          UPDATE "user"
             SET name = ${target.name}, role = ${target.role}, banned = false,
                 "ban_reason" = NULL, "email_verified" = true, "updated_at" = now()
           WHERE id = ${userId}
        `;
      } else {
        userId = randomUUID();
        await sql`
          INSERT INTO "user" (id, name, email, "email_verified", image, "created_at", "updated_at", role, banned)
          VALUES (${userId}, ${target.name}, ${target.email}, true, NULL, now(), now(), ${target.role}, false)
        `;
      }

      const [credential] = await sql`
        SELECT id FROM account
         WHERE "user_id" = ${userId} AND "provider_id" = 'credential'
         LIMIT 1
      `;
      if (credential) {
        await sql`
          UPDATE account SET password = ${passwordHash}, "updated_at" = now()
           WHERE id = ${credential.id}
        `;
      } else {
        await sql`
          INSERT INTO account (id, "account_id", "provider_id", "user_id", password, "created_at", "updated_at")
          VALUES (${randomUUID()}, ${userId}, 'credential', ${userId}, ${passwordHash}, now(), now())
        `;
      }

      if (target.role === "admin") {
        await sql`DELETE FROM member_profiles WHERE "user_id" = ${userId}`;
      } else {
        const [profile] = await sql`
          SELECT user_id FROM member_profiles WHERE "user_id" = ${userId} LIMIT 1
        `;
        if (profile) {
          await sql`
            UPDATE member_profiles
               SET "member_code" = ${target.memberCode}, "account_status" = 'active', "updated_at" = now()
             WHERE "user_id" = ${userId}
          `;
        } else {
          await sql`
            INSERT INTO member_profiles ("user_id", "member_code", "account_status", "created_at", "updated_at")
            VALUES (${userId}, ${target.memberCode}, 'active', now(), now())
          `;
        }
      }

      const [check] = await sql`
        SELECT u.email, u.role, u.banned, p.account_status, a.password
          FROM "user" u
          LEFT JOIN member_profiles p ON p.user_id = u.id
          LEFT JOIN account a ON a.user_id = u.id AND a.provider_id = 'credential'
         WHERE u.id = ${userId}
      `;
      if (check.email !== target.email || check.role !== target.role || check.banned) {
        fail(`Verification failed for ${target.email} (email/role/banned mismatch).`);
      }
      if (target.role === "member" && check.account_status !== "active") {
        fail(`Verification failed for ${target.email}: account_status is not active.`);
      }
      if (!check.password) fail(`Verification failed for ${target.email}: credential account missing.`);
      const passwordOk = await verifyPassword({ hash: check.password, password });
      if (!passwordOk) fail(`Verification failed for ${target.email}: password hash mismatch.`);
      console.log(`[seed-local] ok  ${target.role.padEnd(6)} ${target.email}`);
    }

    const [settings] = await sql`SELECT id FROM system_settings WHERE id = 'default' LIMIT 1`;
    if (!settings) {
      await sql`
        INSERT INTO system_settings (id, timezone, "checkin_lead_minutes", "checkin_close_minutes",
                                     "late_after_minutes", "backup_token_length", "updated_at")
        VALUES ('default', 'Asia/Jakarta (WIB)', 5, 20, 10, 8, now())
      `;
    }

    const [counts] = await sql`
      SELECT
        (SELECT count(*)::int FROM "user") AS users,
        (SELECT count(*)::int FROM "user" WHERE role = 'admin') AS admins,
        (SELECT count(*)::int FROM "user" WHERE role = 'member') AS members,
        (SELECT count(*)::int FROM meetings) AS meetings,
        (SELECT count(*)::int FROM meeting_series) AS series,
        (SELECT count(*)::int FROM meeting_participants) AS participants,
        (SELECT count(*)::int FROM attendance_sessions) AS sessions,
        (SELECT count(*)::int FROM attendance_codes) AS codes,
        (SELECT count(*)::int FROM attendance_code_attempts) AS attempts,
        (SELECT count(*)::int FROM attendance_records) AS records,
        (SELECT count(*)::int FROM leave_requests) AS leaves,
        (SELECT count(*)::int FROM member_streaks) AS streaks,
        (SELECT count(*)::int FROM audit_logs) AS audits
    `;
    console.log("[seed-local] database counts:", JSON.stringify(counts));
    if (counts.users !== 5 || counts.admins !== 1 || counts.members !== 4) {
      fail("Target account count mismatch: expected exactly 5 users (1 admin + 4 members). Remove unrelated/demo accounts and re-run.");
    }
    const dirty = ["meetings", "series", "participants", "sessions", "codes", "attempts", "records", "leaves", "streaks", "audits"]
      .filter((key) => counts[key] !== 0);
    if (dirty.length > 0) {
      console.warn(`[seed-local] WARNING: business data is not empty (${dirty.join(", ")}). Nothing was deleted.`);
    } else {
      console.log("[seed-local] business data is clean (0 meetings, attendance, leaves, streaks, audits).");
    }
    console.log("[seed-local] done. Passwords are the env values; they were not printed or stored.");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("[seed-local] failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});