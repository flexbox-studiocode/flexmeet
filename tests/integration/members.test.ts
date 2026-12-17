import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { EVIDENCE_DIR } from "@/server/evidence";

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
  /** Diisi saat uji avatar perlu mengaku sebagai anggota lain. */
  memberActorId: null as string | null,
}));

vi.mock("@/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http")>();
  // Identitas uji: admin untuk `requireAdmin`, dan `getActor` mengikuti
  // `memberActorId` bila diisi (untuk uji 403 anggota bukan pemilik).
  const actorFor = (userId: string) => ({
    userId,
    name: userId === hoisted.adminId ? "Admin Uji" : "Anggota Uji",
    email: "admin-uji@fix1.test",
    role: (userId === hoisted.adminId ? "admin" : "member") as
      | "admin"
      | "member",
    accountStatus: "active" as const,
    memberCode: null,
    authenticatedAt: new Date().toISOString(),
  });
  return {
    ...actual,
    requireAdmin: async () => actorFor(hoisted.adminId),
    getActor: async () => actorFor(hoisted.memberActorId ?? hoisted.adminId),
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

/**
 * Uji integrasi avatar anggota: PUT/DELETE oleh admin, GET penyajian berkas.
 *
 * Validasi MIME + magic bytes memakai helper `saveEvidenceFromDataUrl` yang
 * sungguhan (berkas ditulis ke UPLOAD_DIR lalu dibersihkan di afterAll).
 */
suite("Avatar anggota (integrasi)", () => {
  const sql = postgres(sqlUrl as string, {
    max: 2,
    prepare: false,
    onnotice: () => {},
  });
  const run = Math.random().toString(16).slice(2, 10);
  const adminId = hoisted.adminId;
  const createdIds: string[] = [];

  // PNG 1x1 piksel yang valid (magic bytes 89 50 4E 47).
  const pngDataUrl =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  // Magic bytes salah: isinya teks biasa walau MIME-nya mengaku PNG.
  const badMagicDataUrl = `data:image/png;base64,${Buffer.from(
    "ini-bukan-gambar-png-sama-sekali"
  ).toString("base64")}`;

  type Handler = (
    request: Request,
    ctx: { params: Promise<{ id: string }> }
  ) => Promise<Response>;
  let PUT: Handler;
  let DELETE: Handler;
  let GET: Handler;

  const createMember = async (label: string): Promise<string> => {
    const id = `fix1-av-${label}-${run}`;
    createdIds.push(id);
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${id}, ${`Anggota ${label}`}, ${`fix1-av-${run}-${label}@fix1.test`}, true, 'member', false)
    `;
    await sql`
      INSERT INTO member_profiles ("user_id", "member_code", "account_status")
      VALUES (${id}, ${`AV-${label}-${run}`}, 'active')
    `;
    return id;
  };

  const put = (id: string, dataUrl: string) =>
    PUT(
      new Request(`http://localhost:3000/api/admin/members/${id}/avatar`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dataUrl }),
      }),
      { params: Promise.resolve({ id }) }
    );

  const del = (id: string) =>
    DELETE(
      new Request(`http://localhost:3000/api/admin/members/${id}/avatar`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id }) }
    );

  const get = (id: string) =>
    GET(new Request(`http://localhost:3000/api/members/${id}/avatar`), {
      params: Promise.resolve({ id }),
    });

  const avatarPathOf = async (id: string): Promise<string | null> => {
    const [row] = await sql`
      SELECT avatar_path FROM member_profiles WHERE user_id = ${id}
    `;
    return (row?.avatar_path as string | null) ?? null;
  };

  beforeAll(async () => {
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${adminId}, 'Admin Avatar', ${`fix1-av-admin-${run}@fix1.test`}, true, 'admin', false)
      ON CONFLICT (id) DO NOTHING
    `;
    ({ PUT, DELETE } = (await import(
      "@/app/api/admin/members/[id]/avatar/route"
    )) as { PUT: Handler; DELETE: Handler });
    ({ GET } = (await import("@/app/api/members/[id]/avatar/route")) as {
      GET: Handler;
    });
  });

  afterEach(() => {
    // Kembalikan identitas uji ke admin agar tes berikutnya tidak terpengaruh.
    hoisted.memberActorId = null;
  });

  afterAll(async () => {
    if (createdIds.length > 0) {
      // Bersihkan berkas avatar yang mungkin belum terhapus.
      const rows = await sql`
        SELECT avatar_path FROM member_profiles WHERE user_id = ANY(${createdIds})
      `;
      for (const row of rows) {
        const stored = row.avatar_path as string | null;
        if (!stored) continue;
        await unlink(path.join(EVIDENCE_DIR, path.basename(stored))).catch(
          () => {}
        );
      }
      await sql`
        DELETE FROM audit_logs
         WHERE actor_id = ${adminId} OR entity_id = ANY(${createdIds})
      `;
      // Cascade menghapus profil anggota.
      await sql`DELETE FROM "user" WHERE id = ANY(${createdIds})`;
    }
    // Baris admin uji dihapus paling akhir (dipakai bersama suite pertama).
    await sql`DELETE FROM "user" WHERE id = ${adminId}`;
    await sql.end({ timeout: 5 });
  });

  it("PUT menolak dataUrl dengan magic bytes salah (422) tanpa mengubah DB", async () => {
    const id = await createMember("magic");

    const res = await put(id, badMagicDataUrl);

    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("VALIDATION_ERROR");
    expect(await avatarPathOf(id)).toBeNull();
  });

  it("PUT menyimpan avatar PNG valid dan GET menyajikannya dengan header privat", async () => {
    const id = await createMember("upload");

    const res = await put(id, pngDataUrl);
    expect(res.status).toBe(200);
    expect((await res.json()).avatarUrl).toBe(`/api/members/${id}/avatar`);

    const stored = await avatarPathOf(id);
    expect(typeof stored).toBe("string");
    expect(stored).toMatch(/\.png$/);

    const image = await get(id);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toContain("image/png");
    expect(image.headers.get("cache-control")).toBe("private, no-store");
    const bytes = Buffer.from(await image.arrayBuffer());
    expect([bytes[0], bytes[1], bytes[2], bytes[3]]).toEqual([
      0x89, 0x50, 0x4e, 0x47,
    ]);
  });

  it("GET avatar anggota bukan pemilik ditolak 403", async () => {
    const ownerId = await createMember("owner");
    const otherId = await createMember("other");
    await put(ownerId, pngDataUrl);

    hoisted.memberActorId = otherId;
    const res = await get(ownerId);

    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("FORBIDDEN");
  });

  it("DELETE menghapus avatar dan mengosongkan kolom avatar_path", async () => {
    const id = await createMember("delete");
    await put(id, pngDataUrl);
    const stored = await avatarPathOf(id);
    expect(stored).not.toBeNull();

    const res = await del(id);
    expect(res.status).toBe(200);
    expect((await res.json()).avatarUrl).toBeNull();
    expect(await avatarPathOf(id)).toBeNull();

    // Berkas benar-benar hilang: GET berikutnya menjadi 404.
    const after = await get(id);
    expect(after.status).toBe(404);
    expect((await after.json()).code).toBe("NOT_FOUND");
    await unlink(path.join(EVIDENCE_DIR, path.basename(stored as string))).catch(
      () => {}
    );
  });
});

/**
 * Uji integrasi reset kata sandi oleh admin + proteksi suspend diri sendiri.
 *
 * `requireAdmin` dipalsukan menjadi admin uji (lihat `vi.mock` di atas), jadi
 * `hoisted.adminId` adalah aktor untuk seluruh berkas ini.
 */
suite("Reset password & suspend-self (integrasi)", () => {
  const sql = postgres(sqlUrl as string, {
    max: 2,
    prepare: false,
    onnotice: () => {},
  });
  const run = Math.random().toString(16).slice(2, 10);
  const adminId = hoisted.adminId;
  const createdIds: string[] = [];

  type Handler = (
    request: Request,
    ctx: { params: Promise<{ id: string }> }
  ) => Promise<Response>;
  let POST: Handler;
  let PATCH: Handler;

  /** Buat anggota dengan baris `account` (credential) dan dua sesi aktif. */
  const createMember = async (
    label: string,
    opts: { withAccount?: boolean } = {}
  ): Promise<string> => {
    const id = `fix1-pw-${label}-${run}`;
    createdIds.push(id);
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${id}, ${`Anggota ${label}`}, ${`fix1-pw-${run}-${label}@fix1.test`}, true, 'member', false)
    `;
    await sql`
      INSERT INTO member_profiles ("user_id", "member_code", "account_status")
      VALUES (${id}, ${`PW-${label}-${run}`}, 'active')
    `;
    if (opts.withAccount !== false) {
      await sql`
        INSERT INTO account (id, account_id, provider_id, user_id, password)
        VALUES (${`acc-${id}`}, ${id}, 'credential', ${id}, ${"$2b$10$hashawalhashawalhashawalhashawalhashawalhashawala"})
      `;
      await sql`
        INSERT INTO session (id, expires_at, token, user_id)
        VALUES (${`sess1-${id}`}, ${new Date(Date.now() + 86_400_000)}, ${`tok1-${id}`}, ${id})
      `;
      await sql`
        INSERT INTO session (id, expires_at, token, user_id)
        VALUES (${`sess2-${id}`}, ${new Date(Date.now() + 86_400_000)}, ${`tok2-${id}`}, ${id})
      `;
    }
    return id;
  };

  const postPassword = (id: string, body: unknown) =>
    POST(
      new Request(`http://localhost:3000/api/admin/members/${id}/password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id }) }
    );

  const patchStatus = (id: string, body: unknown) =>
    PATCH(
      new Request(`http://localhost:3000/api/admin/members/${id}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id }) }
    );

  const passwordOf = async (id: string): Promise<string | null> => {
    const [row] = await sql`
      SELECT password FROM account WHERE user_id = ${id} AND provider_id = 'credential'
    `;
    return (row?.password as string | null) ?? null;
  };

  const sessionCountOf = async (id: string): Promise<number> => {
    const [row] = await sql`
      SELECT count(*)::int AS n FROM session WHERE user_id = ${id}
    `;
    return row.n as number;
  };

  beforeAll(async () => {
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${adminId}, 'Admin Uji', ${`fix1-pw-admin-${run}@fix1.test`}, true, 'admin', false)
      ON CONFLICT (id) DO NOTHING
    `;
    ({ POST } = (await import(
      "@/app/api/admin/members/[id]/password/route"
    )) as { POST: Handler });
    ({ PATCH } = (await import(
      "@/app/api/admin/members/[id]/status/route"
    )) as { PATCH: Handler });
  });

  afterAll(async () => {
    if (createdIds.length > 0) {
      await sql`
        DELETE FROM audit_logs
         WHERE actor_id = ${adminId} OR entity_id = ANY(${createdIds})
      `;
      // Cascade menghapus baris account, session, dan profil terkait.
      await sql`DELETE FROM "user" WHERE id = ANY(${createdIds})`;
    }
    await sql`DELETE FROM "user" WHERE id = ${adminId}`;
    await sql.end({ timeout: 5 });
  });

  it("tidak mereset akun admin lewat alat anggota", async () => {
    const res = await postPassword(hoisted.adminId, { password: "RahasiaBaru123" });
    expect(res.status).toBe(403);
  });

  it("reset password menimpa hash lama dan menghapus sesi target", async () => {
    const id = await createMember("reset");
    const before = await passwordOf(id);
    expect(await sessionCountOf(id)).toBe(2);

    const res = await postPassword(id, { password: "RahasiaBaru123" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true });
    // Respons tidak boleh membocorkan kata sandi maupun hash-nya.
    expect(JSON.stringify(body)).not.toMatch(/RahasiaBaru123|\$2[aby]\$|password/i);

    const after = await passwordOf(id);
    expect(after).not.toBe(before);

    // Respons tidak boleh membocorkan kata sandi maupun hash-nya.
    expect(JSON.stringify(body)).not.toMatch(/RahasiaBaru123|\$2[aby]\$|password/i);
    expect(await sessionCountOf(id)).toBe(0);
  });

  it("reset password menolak kata sandi kurang dari 8 karakter (422)", async () => {
    const id = await createMember("short");

    const res = await postPassword(id, { password: "pendek" });
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("VALIDATION_ERROR");
  });

  it("reset password mengembalikan 404 bila akun tanpa kredensial", async () => {
    const id = await createMember("nocred", { withAccount: false });

    const res = await postPassword(id, { password: "RahasiaBaru123" });
    expect(res.status).toBe(404);
  });

  it("admin tidak boleh suspend dirinya sendiri (409)", async () => {
    const res = await patchStatus(adminId, { status: "suspended" });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("SELF_SUSPEND_NOT_ALLOWED");
  });

  it("admin tidak boleh mengaktifkan dirinya sendiri lewat guard ini (409)", async () => {
    const res = await patchStatus(adminId, { status: "active" });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("SELF_SUSPEND_NOT_ALLOWED");
  });

  it("suspend anggota lain tetap berjalan normal", async () => {
    const id = await createMember("status");

    const res = await patchStatus(id, { status: "suspended" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accountStatus).toBe("suspended");

    const [row] = await sql`
      SELECT banned FROM "user" WHERE id = ${id}
    `;
    expect(row.banned).toBe(true);
  });
});
