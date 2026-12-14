import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import postgres from "postgres";

/**
 * Uji integrasi nyata untuk `POST /api/admin/members`.
 *
 * Hanya berjalan bila DATABASE_URL (dan idealnya MIGRATION_DATABASE_URL) menunjuk
 * ke database FlexMeet yang sudah dimigrasi. Tanpa database, seluruh suite
 * dilewati agar `npm test` tetap hijau di mesin tanpa Postgres.
 *
 * Sesi admin dipalsukan lewat `vi.mock("@/server/http")`; sisanya (schema,
 * transaksi, advisory lock, constraint unik) memakai database sungguhan.
 */
const dbUrl = process.env.DATABASE_URL;
const sqlUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const suite = dbUrl && sqlUrl ? describe : describe.skip;

const hoisted = vi.hoisted(() => ({
  adminId: `fix1-admin-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`,
}));

vi.mock("@/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http")>();
  return {
    ...actual,
    requireAdmin: async () => ({
      userId: hoisted.adminId,
      name: "Admin Uji",
      email: "admin-uji@fix1.test",
      role: "admin" as const,
      accountStatus: "active" as const,
      memberCode: null,
      authenticatedAt: new Date().toISOString(),
    }),
  };
});

type PostHandler = (request: Request) => Promise<Response>;

suite("POST /api/admin/members (integrasi)", () => {
  const sql = postgres(sqlUrl as string, {
    max: 2,
    prepare: false,
    onnotice: () => {},
  });
  const run = Math.random().toString(16).slice(2, 10);
  const createdEmails: string[] = [];
  let POST: PostHandler;

  const emailFor = (label: string) => {
    const email = `fix1-${run}-${label}@fix1.test`;
    createdEmails.push(email);
    return email;
  };

  const post = (body: Record<string, unknown>) =>
    POST(
      new Request("http://localhost:3000/api/admin/members", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    );

  beforeAll(async () => {
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${hoisted.adminId}, 'Admin Uji', ${emailFor("admin")}, true, 'admin', false)
    `;
    ({ POST } = (await import("@/app/api/admin/members/route")) as {
      POST: PostHandler;
    });
  });

  afterAll(async () => {
    if (createdEmails.length > 0) {
      const ids = await sql`
        SELECT id FROM "user" WHERE email = ANY(${createdEmails})
      `;
      const userIds = ids.map((row) => row.id as string);
      if (userIds.length > 0) {
        await sql`
          DELETE FROM audit_logs
           WHERE actor_id = ANY(${userIds}) OR entity_id = ANY(${userIds})
        `;
        // Cascade menghapus profil, akun, dan token aktivasi terkait.
        await sql`DELETE FROM "user" WHERE id = ANY(${userIds})`;
      }
    }
    await sql.end({ timeout: 5 });
  });

  it("provisioning langsung: aktif, email terverifikasi, tanpa token aktivasi", async () => {
    const email = emailFor("direct");
    const res = await post({
      name: "Anggota Langsung",
      email,
      memberCode: `DR-${run}`,
      password: "rahasia123",
      provisionMode: "direct",
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.accountStatus).toBe("active");
    expect(body.activationToken).toBeUndefined();
    expect(body.activationUrl).toBeUndefined();

    const [row] = await sql`
      SELECT u."email_verified", p.account_status,
             (SELECT count(*)::int FROM account_activation_tokens t WHERE t.user_id = u.id) AS tokens
        FROM "user" u
        JOIN member_profiles p ON p.user_id = u.id
       WHERE u.email = ${email}
    `;
    expect(row.email_verified).toBe(true);
    expect(row.account_status).toBe("active");
    expect(row.tokens).toBe(0);
  });

  it("provisioning undangan: status invited, token aktivasi dibuat", async () => {
    const email = emailFor("invite");
    const res = await post({
      name: "Anggota Undangan",
      email,
      provisionMode: "invite",
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.accountStatus).toBe("invited");
    expect(typeof body.activationToken).toBe("string");
    expect(String(body.activationUrl)).toContain("/activate?email=");

    const [row] = await sql`
      SELECT u."email_verified", p.account_status,
             (SELECT count(*)::int FROM account_activation_tokens t WHERE t.user_id = u.id) AS tokens
        FROM "user" u
        JOIN member_profiles p ON p.user_id = u.id
       WHERE u.email = ${email}
    `;
    expect(row.email_verified).toBe(false);
    expect(row.account_status).toBe("invited");
    expect(row.tokens).toBe(1);
  });

  it("menolak memberCode duplikat tanpa membedakan huruf besar/kecil", async () => {
    const code = `DUP-${run}`;
    const first = await post({
      name: "Anggota Pertama",
      email: emailFor("dup-first"),
      memberCode: code,
      provisionMode: "invite",
    });
    expect(first.status).toBe(201);

    const second = await post({
      name: "Anggota Kedua",
      email: emailFor("dup-second"),
      memberCode: code.toLowerCase(),
      provisionMode: "invite",
    });
    expect(second.status).toBe(409);
    expect((await second.json()).code).toBe("MEMBER_CODE_TAKEN");
  });

  it("permintaan bersamaan dengan memberCode sama menghasilkan satu 201 dan satu 409", async () => {
    const code = `RACE-${run}`;
    const [a, b] = await Promise.all([
      post({
        name: "Balapan A",
        email: emailFor("race-a"),
        memberCode: code,
        provisionMode: "invite",
      }),
      post({
        name: "Balapan B",
        email: emailFor("race-b"),
        memberCode: code.toLowerCase(),
        provisionMode: "invite",
      }),
    ]);

    const statuses = [a.status, b.status].sort((x, y) => x - y);
    expect(statuses).toEqual([201, 409]);
    const conflict = a.status === 409 ? a : b;
    expect((await conflict.json()).code).toBe("MEMBER_CODE_TAKEN");
  });
});
