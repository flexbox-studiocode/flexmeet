import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { hashPassword } from "better-auth/crypto";

/**
 * Seed script — idempotent.
 *
 * Creates:
 *   - one admin account (email/password from env or documented defaults)
 *   - one demo member account, already active
 *   - default system settings
 *
 * Demo *data* (meetings/records) is intentionally NOT seeded: the product is
 * admin-driven, and the frontend mock mode still ships its own demo dataset.
 *
 * Run with: npm run db:seed
 * Uses MIGRATION_DATABASE_URL (schema owner) so it can also write seed rows.
 *
 * The built-in passwords are published in the docs, so seeding a non-loopback
 * database (a deploy, a shared staging box) requires explicit SEED_*_PASSWORD
 * values: otherwise this script would create an admin with known credentials.
 */

config({ path: ".env.local" });
config();

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error(
    "[seed] MIGRATION_DATABASE_URL (or DATABASE_URL) is not set. Add it to .env.local."
  );
  process.exit(1);
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "postgres", "db", "host.docker.internal"]);
try {
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host) && !(process.env.SEED_ADMIN_PASSWORD && process.env.SEED_MEMBER_PASSWORD)) {
    console.error(
      `[seed] refusing to seed a non-local database (${host}) with the documented default passwords.\n` +
        "        Set SEED_ADMIN_PASSWORD and SEED_MEMBER_PASSWORD to real values first."
    );
    process.exit(1);
  }
} catch {
  console.error("[seed] MIGRATION_DATABASE_URL is not a valid URL.");
  process.exit(1);
}

const ADMIN_EMAIL = (process.env.SEED_ADMIN_EMAIL || "admin@flexbox.local").toLowerCase();
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "FlexMeetAdmin123!";
const ADMIN_NAME = process.env.SEED_ADMIN_NAME || "Admin FlexBox";

const MEMBER_EMAIL = (process.env.SEED_MEMBER_EMAIL || "nara@flexbox.local").toLowerCase();
const MEMBER_PASSWORD = process.env.SEED_MEMBER_PASSWORD || "FlexMeetMember123!";
const MEMBER_NAME = process.env.SEED_MEMBER_NAME || "Nara Putri";
const MEMBER_CODE = process.env.SEED_MEMBER_CODE || "FM-0001";

const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });

interface SeedAccount {
  email: string;
  password: string;
  name: string;
  role: "admin" | "member";
  memberCode: string | null;
  accountStatus: "invited" | "active" | "suspended";
}

async function upsertAccount({
  email,
  password,
  name,
  role,
  memberCode,
  accountStatus,
}: SeedAccount): Promise<string> {
  const passwordHash = await hashPassword(password);

  const [existing] = await sql`SELECT id FROM "user" WHERE email = ${email} LIMIT 1`;

  let userId;
  if (existing) {
    userId = existing.id;
    await sql`
      UPDATE "user"
         SET name = ${name}, role = ${role}, banned = false, "ban_reason" = NULL,
             "ban_expires" = NULL, "email_verified" = true, "updated_at" = now()
       WHERE id = ${userId}
    `;
  } else {
    userId = randomUUID();
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", image, "created_at", "updated_at", role, banned)
      VALUES (${userId}, ${name}, ${email}, true, NULL, now(), now(), ${role}, false)
    `;
  }

  const [cred] = await sql`
    SELECT id FROM account WHERE "user_id" = ${userId} AND "provider_id" = 'credential' LIMIT 1
  `;
  if (cred) {
    await sql`
      UPDATE account SET password = ${passwordHash}, "updated_at" = now() WHERE id = ${cred.id}
    `;
  } else {
    await sql`
      INSERT INTO account (id, "account_id", "provider_id", "user_id", password, "created_at", "updated_at")
      VALUES (${randomUUID()}, ${userId}, 'credential', ${userId}, ${passwordHash}, now(), now())
    `;
  }

  if (role === "member") {
    const [profile] = await sql`
      SELECT "user_id" FROM member_profiles WHERE "user_id" = ${userId} LIMIT 1
    `;
    if (profile) {
      await sql`
        UPDATE member_profiles
           SET "member_code" = ${memberCode}, "account_status" = ${accountStatus}, "updated_at" = now()
         WHERE "user_id" = ${userId}
      `;
    } else {
      await sql`
        INSERT INTO member_profiles ("user_id", "member_code", "account_status", "created_at", "updated_at")
        VALUES (${userId}, ${memberCode}, ${accountStatus}, now(), now())
      `;
    }
  }

  return userId;
}

async function main() {
  console.log("[seed] connecting …");

  const adminId = await upsertAccount({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    name: ADMIN_NAME,
    role: "admin",
    memberCode: null,
    accountStatus: "active",
  });

  const memberId = await upsertAccount({
    email: MEMBER_EMAIL,
    password: MEMBER_PASSWORD,
    name: MEMBER_NAME,
    role: "member",
    memberCode: MEMBER_CODE,
    accountStatus: "active",
  });

  const [settings] = await sql`SELECT id FROM system_settings LIMIT 1`;
  if (settings) {
    await sql`
      UPDATE system_settings
         SET timezone = 'Asia/Jakarta (WIB)',
             "checkin_lead_minutes" = 5,
             "checkin_close_minutes" = 20,
             "late_after_minutes" = 10,
             "backup_token_length" = 8,
             "updated_at" = now()
       WHERE id = ${settings.id}
    `;
  } else {
    await sql`
      INSERT INTO system_settings (id, timezone, "checkin_lead_minutes", "checkin_close_minutes",
                                   "late_after_minutes", "backup_token_length", "updated_at")
      VALUES ('default', 'Asia/Jakarta (WIB)', 5, 20, 10, 8, now())
    `;
  }

  console.log("[seed] done.");
  console.log(`  admin  : ${ADMIN_EMAIL} (${adminId})`);
  console.log(`  member : ${MEMBER_EMAIL} (${memberId})`);
  console.log(
    "  passwords come from SEED_ADMIN_PASSWORD / SEED_MEMBER_PASSWORD (or the defaults in scripts/seed.ts)."
  );
  console.log("  Change them immediately after first login in any shared environment.");
}

main()
  .catch((err) => {
    console.error("[seed] failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end({ timeout: 5 });
  });
