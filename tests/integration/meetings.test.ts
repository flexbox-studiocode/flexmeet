import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { jakartaTodayIso } from "@/lib/datetime";

/**
 * Real-PostgreSQL integration for meeting scheduling rules.
 * Runs only with a migrated database (see docs/TESTING_REPORT.md).
 */
const dbUrl = process.env.DATABASE_URL;
const sqlUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const suite = dbUrl && sqlUrl ? describe : describe.skip;

const hoisted = vi.hoisted(() => ({
  adminId: `meeting-admin-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  memberId: `meeting-member-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
}));

vi.mock("@/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http")>();
  return {
    ...actual,
    requireAdmin: async () => ({
      userId: hoisted.adminId,
      name: "Admin Uji",
      email: "admin-meeting@test.local",
      role: "admin" as const,
      accountStatus: "active" as const,
      memberCode: null,
      authenticatedAt: new Date().toISOString(),
    }),
  };
});

type PostHandler = (request: Request) => Promise<Response>;
type IdHandler = (
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) => Promise<Response>;

suite("Meeting scheduling API (integrasi PostgreSQL)", () => {
  const sql = postgres(sqlUrl as string, { max: 2, prepare: false, onnotice: () => {} });
  const run = Math.random().toString(16).slice(2, 8);
  let POST_ONE: PostHandler;
  let POST_SERIES: PostHandler;
  let PATCH_MEETING: IdHandler;
  let DELETE_MEETING: IdHandler;
  const createdMeetingIds: string[] = [];

  // The closure worker may run alongside the test server. Keep fixtures in the future.
  const tomorrow = () => jakartaTodayIso(new Date(Date.now() + 86_400_000));
  const title = (label: string) => `Integrasi ${label} ${run}`;
  const payload = (overrides: Record<string, unknown> = {}) => ({
    title: title("Rapat"),
    description: "Uji integrasi",
    date: tomorrow(),
    startTime: "09:00",
    endTime: "10:00",
    checkinOpenTime: "08:55",
    checkinCloseTime: "09:20",
    lateAfterTime: "09:10",
    countsForStreak: true,
    participantIds: [hoisted.memberId],
    ...overrides,
  });

  const postOne = (body: Record<string, unknown>) =>
    POST_ONE(
      new Request("http://localhost:3000/api/admin/meetings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    );

  const postSeries = (body: Record<string, unknown>) =>
    POST_SERIES(
      new Request("http://localhost:3000/api/admin/meeting-series", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    );

  const cancel = (id: string) =>
    PATCH_MEETING(
      new Request(`http://localhost:3000/api/admin/meetings/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      }),
      { params: Promise.resolve({ id }) }
    );

  const remove = (id: string) =>
    DELETE_MEETING(
      new Request(`http://localhost:3000/api/admin/meetings/${id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id }) }
    );

  beforeAll(async () => {
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${hoisted.adminId}, 'Admin Uji', ${`admin-meeting-${run}@test.local`}, true, 'admin', false)
    `;
    await sql`
      INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${hoisted.memberId}, 'Anggota Uji', ${`member-meeting-${run}@test.local`}, true, 'member', false)
    `;
    await sql`
      INSERT INTO member_profiles ("user_id", "member_code", "account_status")
      VALUES (${hoisted.memberId}, ${`MM-${run}`}, 'active')
    `;
    ({ POST: POST_ONE } = (await import("@/app/api/admin/meetings/route")) as {
      POST: PostHandler;
    });
    ({ POST: POST_SERIES } = (await import("@/app/api/admin/meeting-series/route")) as {
      POST: PostHandler;
    });
    ({ PATCH: PATCH_MEETING, DELETE: DELETE_MEETING } = (await import(
      "@/app/api/admin/meetings/[id]/route"
    )) as { PATCH: IdHandler; DELETE: IdHandler });
  });

  afterAll(async () => {
    if (createdMeetingIds.length > 0) {
      await sql`
        DELETE FROM audit_logs
         WHERE meeting_id = ANY(${createdMeetingIds}) OR entity_id = ANY(${createdMeetingIds})
      `;
      await sql`DELETE FROM meetings WHERE id = ANY(${createdMeetingIds})`;
    }
    await sql`DELETE FROM meeting_series WHERE created_by = ${hoisted.adminId}`;
    await sql`DELETE FROM meetings WHERE created_by = ${hoisted.adminId}`;
    await sql`
      DELETE FROM audit_logs
       WHERE actor_id = ${hoisted.adminId} OR entity_id = ${hoisted.adminId}
    `;
    await sql`DELETE FROM "user" WHERE id = ANY(${[hoisted.adminId, hoisted.memberId]})`;
    await sql.end({ timeout: 5 });
  });

  it("menyimpan pertemuan satu kali dengan nilai HH:mm yang tepat", async () => {
    const res = await postOne(payload({ title: title("Satu Kali") }));
    expect(res.status).toBe(201);
    const meeting = await res.json();
    createdMeetingIds.push(meeting.id);
    const wib = (time: string) => new Date(`${tomorrow()}T${time}:00+07:00`).toISOString();
    expect(meeting.startsAt).toBe(wib("09:00"));
    expect(meeting.endsAt).toBe(wib("10:00"));
    expect(meeting.checkinOpensAt).toBe(wib("08:55"));

    const [row] = await sql`
      SELECT status, (select count(*)::int from meeting_participants where meeting_id = ${meeting.id}) AS participants
      FROM meetings WHERE id = ${meeting.id}
    `;
    expect(row.status).toBe("scheduled");
    expect(row.participants).toBe(1);
  });

  it("menolak waktu selesai lebih awal dari mulai (422)", async () => {
    const res = await postOne(payload({ startTime: "10:00", endTime: "09:00" }));
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("VALIDATION_ERROR");
  });

  it("menolak batas terlambat di luar jendela check-in", async () => {
    const res = await postOne(payload({ lateAfterTime: "09:40" }));
    expect(res.status).toBe(422);
    expect((await res.json()).message).toMatch(/Batas terlambat/);
  });

  it("menolak waktu tidak valid", async () => {
    const res = await postOne(payload({ endTime: "25:00" }));
    expect(res.status).toBe(422);
    expect((await res.json()).message).toMatch(/format HH:mm/i);
  });

  it("menolak tanggal masa lampau", async () => {
    const res = await postOne(payload({ date: "2020-01-01" }));
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("PAST_DATE_NOT_ALLOWED");
  });

  it("menolak peserta kosong pada pertemuan satu kali", async () => {
    const res = await postOne(payload({ participantIds: [] }));
    expect(res.status).toBe(422);
    expect((await res.json()).message).toMatch(/peserta/i);
  });

  it("membuat seri berulang dan menolak rentang tanggal terbalik", async () => {
    const bad = await postSeries({
      ...payload({ title: title("Seri Salah") }),
      frequency: "weekly",
      interval: 1,
      startDate: tomorrow(),
      endDate: "2020-01-01",
      participantIds: [hoisted.memberId],
    });
    expect(bad.status).toBe(422);

    const ok = await postSeries({
      ...payload({ title: title("Seri Baik"), participantIds: [hoisted.memberId] }),
      frequency: "weekly",
      interval: 1,
      startDate: tomorrow(),
      endDate: tomorrow(),
    });
    expect(ok.status).toBe(201);
    const body = await ok.json();
    expect(body.meetings).toHaveLength(1);
    createdMeetingIds.push(body.meetings[0].id);
  });

  it("meeting selesai tidak dapat dihapus dan riwayat tetap tersimpan", async () => {
    const createdRes = await postOne(payload({ title: title("Selesai") }));
    const meeting = await createdRes.json();
    createdMeetingIds.push(meeting.id);

    const [session] = await sql`
      SELECT id FROM attendance_sessions WHERE meeting_id = ${meeting.id}
    `;
    await sql`UPDATE attendance_sessions SET status = 'closed', closed_at = now() WHERE id = ${session.id}`;
    await sql`UPDATE meetings SET status = 'completed' WHERE id = ${meeting.id}`;
    await sql`
      INSERT INTO attendance_records (meeting_id, user_id, status, checkin_method, checked_in_at)
      VALUES (${meeting.id}, ${hoisted.memberId}, 'present', 'qr', now())
    `;

    const res = await remove(meeting.id);
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("ATTENDANCE_RECORDS_EXIST");

    const [remaining] = await sql`
      SELECT count(*)::int AS n FROM attendance_records WHERE meeting_id = ${meeting.id}
    `;
    expect(remaining.n).toBe(1);
  });

  it("menolak hapus permanen saat sesi absensi masih terbuka (409)", async () => {
    const createdRes = await postOne(payload({ title: title("Sesi Terbuka") }));
    const meeting = await createdRes.json();
    createdMeetingIds.push(meeting.id);

    const [session] = await sql`
      SELECT id FROM attendance_sessions WHERE meeting_id = ${meeting.id}
    `;
    await sql`UPDATE attendance_sessions SET status = 'open', opened_at = now() WHERE id = ${session.id}`;

    const res = await remove(meeting.id);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("SESSION_OPEN");
    expect(body.message).toBe(
      "Tutup sesi absensi terlebih dahulu sebelum menghapus pertemuan."
    );
  });

  it("mempertahankan riwayat izin saat belum ada catatan absensi", async () => {
    const meeting = await (await postOne(payload({ title: title("Riwayat izin") }))).json();
    createdMeetingIds.push(meeting.id);
    await sql`INSERT INTO leave_requests (meeting_id, user_id, reason)
      VALUES (${meeting.id}, ${hoisted.memberId}, 'Uji riwayat')`;
    expect((await remove(meeting.id)).status).toBe(409);
    expect(await sql`SELECT id FROM leave_requests WHERE meeting_id = ${meeting.id}`).toHaveLength(1);
  });

  it("menolak admin sebagai peserta dan mengunci daftar setelah sesi berakhir", async () => {
    expect((await postOne(payload({ participantIds: [hoisted.adminId] }))).status).toBe(422);
    const meeting = await (await postOne(payload({ title: title("Kunci peserta") }))).json();
    createdMeetingIds.push(meeting.id);
    const { PUT } = await import("@/app/api/admin/meetings/[id]/participants/route");
    const update = () => PUT(new Request("http://localhost:3000/", {
      method: "PUT",
      body: JSON.stringify({ participantIds: [hoisted.memberId] }),
    }), { params: Promise.resolve({ id: meeting.id }) });
    expect((await update()).status).toBe(200);
    await sql`UPDATE attendance_sessions SET status = 'closed' WHERE meeting_id = ${meeting.id}`;
    expect((await update()).status).toBe(409);
  });

  it("meeting tanpa riwayat dapat dihapus permanen", async () => {
    const createdRes = await postOne(payload({ title: title("Dihapus") }));
    const meeting = await createdRes.json();

    const res = await remove(meeting.id);
    expect(res.status).toBe(200);

    const [remaining] = await sql`
      SELECT count(*)::int AS n FROM meetings WHERE id = ${meeting.id}
    `;
    expect(remaining.n).toBe(0);
  });

  it("membatalkan pertemuan mempertahankan data dan mencabut QR", async () => {
    const createdRes = await postOne(payload({ title: title("Batal") }));
    const meeting = await createdRes.json();
    createdMeetingIds.push(meeting.id);

    const [session] = await sql`
      SELECT id FROM attendance_sessions WHERE meeting_id = ${meeting.id}
    `;
    await sql`UPDATE attendance_sessions SET status = 'open', opened_at = now() WHERE id = ${session.id}`;
    await sql`
      INSERT INTO attendance_codes (session_id, code_type, secret_ciphertext, secret_hash, expires_at)
      VALUES (${session.id}, 'qr', 'v1:test', ${`hash-${run}`}, now() + interval '1 hour')
    `;

    const res = await cancel(meeting.id);
    expect(res.status).toBe(200);

    const [row] = await sql`
      SELECT m.status, s.status AS session_status
        FROM meetings m
        JOIN attendance_sessions s ON s.meeting_id = m.id
       WHERE m.id = ${meeting.id}
    `;
    expect(row.status).toBe("cancelled");
    expect(row.session_status).toBe("closed");

    const [revoked] = await sql`
      SELECT count(*)::int AS n
        FROM attendance_codes
       WHERE session_id = ${session.id} AND revoked_at IS NOT NULL
    `;
    expect(revoked.n).toBeGreaterThanOrEqual(1);
  });
});
