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
