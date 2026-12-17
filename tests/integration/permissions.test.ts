import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import postgres from "postgres";

/**
 * Real-PostgreSQL integration for period leave requests: submit validation
 * (membership, present/late guard, overlap) and review across meetings without
 * overwriting an actual check-in. Skips when no migrated database is configured.
 */
const dbUrl = process.env.DATABASE_URL;
const sqlUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const suite = dbUrl && sqlUrl ? describe : describe.skip;

const hoisted = vi.hoisted(() => ({
  adminId: `leave-admin-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  memberId: `leave-member-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
}));

vi.mock("@/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http")>();
  const actor = (userId: string, name: string, role: "admin" | "member") => ({
    userId,
    name,
    email: `${userId}@test.local`,
    role,
    accountStatus: "active" as const,
    memberCode: null,
    authenticatedAt: new Date().toISOString(),
  });
  return {
    ...actual,
    getActor: async () => actor(hoisted.memberId, "Anggota Izin", "member"),
    requireAdmin: async () => actor(hoisted.adminId, "Admin Izin", "admin"),
  };
});

type PostHandler = (request: Request) => Promise<Response>;
type ReviewHandler = (
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) => Promise<Response>;

suite("Period leave requests (integrasi PostgreSQL)", () => {
  const sql = postgres(sqlUrl as string, { max: 2, prepare: false, onnotice: () => {} });
  const run = Math.random().toString(16).slice(2, 8);
  let POST_PERMISSION: PostHandler;
  let POST_REVIEW: ReviewHandler;
  const meetingIds: string[] = [];
  const createdBy = hoisted.adminId;

  async function createMeeting(date: string, label: string): Promise<string> {
    const [row] = await sql`
      INSERT INTO meetings
        (title, starts_at, ends_at, checkin_opens_at, checkin_closes_at, late_after, created_by)
      VALUES (
        ${`Izin ${label} ${run}`},
        ${`${date}T09:00:00+07:00`},
        ${`${date}T10:00:00+07:00`},
        ${`${date}T08:55:00+07:00`},
        ${`${date}T09:20:00+07:00`},
        ${`${date}T09:10:00+07:00`},
        ${createdBy}
      )
      RETURNING id
    `;
    meetingIds.push(row.id);
    await sql`
      INSERT INTO meeting_participants (meeting_id, user_id, added_by)
      VALUES (${row.id}, ${hoisted.memberId}, ${createdBy})
    `;
    return row.id;
  }

  const submit = (body: Record<string, unknown>) =>
    POST_PERMISSION(
      new Request("http://localhost:3000/api/permissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    );

  const review = (id: string, body: Record<string, unknown>) =>
    POST_REVIEW(
      new Request(`http://localhost:3000/api/admin/permissions/${id}/review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id }) }
    );

  beforeAll(async () => {
    await sql`INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${hoisted.adminId}, 'Admin Izin', ${`admin-leave-${run}@test.local`}, true, 'admin', false)`;
    await sql`INSERT INTO "user" (id, name, email, "email_verified", role, banned)
      VALUES (${hoisted.memberId}, 'Anggota Izin', ${`member-leave-${run}@test.local`}, true, 'member', false)`;
    await sql`INSERT INTO member_profiles ("user_id", "member_code", "account_status")
      VALUES (${hoisted.memberId}, ${`ML-${run}`}, 'active')`;

    await createMeeting("2035-01-01", "Terbuka");
    const checkedInMeeting = await createMeeting("2035-01-02", "Hadir");
    await createMeeting("2035-01-03", "Kosong");
    await sql`
      INSERT INTO attendance_records (meeting_id, user_id, status, checkin_method, checked_in_at)
      VALUES (${checkedInMeeting}, ${hoisted.memberId}, 'present', 'qr', now())
    `;

    ({ POST: POST_PERMISSION } = (await import("@/app/api/permissions/route")) as {
      POST: PostHandler;
    });
    ({ POST: POST_REVIEW } = (await import(
      "@/app/api/admin/permissions/[id]/review/route"
    )) as { POST: ReviewHandler });
  });

  afterAll(async () => {
    if (meetingIds.length > 0) {
      await sql`DELETE FROM meetings WHERE id = ANY(${meetingIds})`;
    }
    await sql`DELETE FROM audit_logs WHERE actor_id = ${hoisted.adminId}`;
    await sql`DELETE FROM leave_requests WHERE user_id = ${hoisted.memberId}`;
    await sql`DELETE FROM "user" WHERE id = ANY(${[hoisted.adminId, hoisted.memberId]})`;
    await sql.end({ timeout: 5 });
  });

  it("membuat izin periode untuk rentang yang berisi pertemuan wajib", async () => {
    const res = await submit({
      requestType: "period",
      startDate: "2035-01-01",
      endDate: "2035-01-01",
      reason: "Acara keluarga",
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.requestType).toBe("period");
    expect(body.meetingId).toBeNull();
    expect(body.startDate).toBe("2035-01-01");
  });

  it("menolak rentang tanpa pertemuan wajib (403)", async () => {
    const res = await submit({
      requestType: "period",
      startDate: "2035-02-01",
      endDate: "2035-02-02",
      reason: "Acara keluarga",
    });
    expect(res.status).toBe(403);
  });

  it("menolak pengajuan izin periode setelah check-in tanpa keterangan (409)", async () => {
    const res = await submit({
      requestType: "period",
      startDate: "2035-01-02",
      endDate: "2035-01-02",
      reason: "Acara keluarga",
    });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("ALREADY_CHECKED_IN");
  });

  it("menerima izin periode setelah check-in bila menyertakan penjelasan tanpa mengubah kehadiran", async () => {
    const res = await submit({
      requestType: "period",
      startDate: "2035-01-02",
      endDate: "2035-01-03",
      reason: "Acara keluarga",
      description: "Sudah check-in tetapi tetap mengajukan izin untuk keperluan keluarga.",
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.submittedAfterCheckin).toBe(true);
    expect(body.status).toBe("pending");

    // Attendance record remains present: submission never overwrites it.
    const [record] = await sql`
      SELECT ar.status FROM attendance_records ar
      JOIN meetings m ON m.id = ar.meeting_id
      WHERE ar.user_id = ${hoisted.memberId} AND m.title LIKE 'Izin Hadir %'
    `;
    expect(record.status).toBe("present");
  });

  it("menyetujui periode mengisi excused tanpa menimpa present", async () => {
    const [leave] = await sql`
      INSERT INTO leave_requests (user_id, request_type, start_date, end_date, reason, status)
      VALUES (${hoisted.memberId}, 'period', '2035-01-02', '2035-01-03', 'Sakit', 'pending')
      RETURNING id
    `;
    const res = await review(leave.id, { decision: "approved", reviewNote: "Disetujui" });
    expect(res.status).toBe(200);

    const rows = await sql`
      SELECT m.title, r.status
        FROM meetings m
        JOIN attendance_records r ON r.meeting_id = m.id AND r.user_id = ${hoisted.memberId}
       WHERE m.id = ANY(${meetingIds})
       ORDER BY m.starts_at
    `;
    const byTitle = new Map(rows.map((row) => [row.title, row.status]));
    expect(byTitle.get(`Izin Hadir ${run}`)).toBe("present");
    expect(byTitle.get(`Izin Kosong ${run}`)).toBe("excused");

    const [audit] = await sql`
      SELECT meeting_id, metadata
        FROM audit_logs
       WHERE entity_id = ${leave.id} AND action = 'permission.approved'
    `;
    expect(audit.meeting_id).toBeNull();
    expect(audit.metadata.requestType).toBe("period");
  });
  it("serializes reviewers and records a timed manual correction and audit", async () => {
    const [leave] = await sql`
      INSERT INTO leave_requests (user_id, meeting_id, request_type, reason, status)
      VALUES (${hoisted.memberId}, ${meetingIds[2]}, 'meeting', 'Koreksi', 'pending') RETURNING id`;
    const decision = { decision: "approved", attendanceAction: "late", correctionReason: "Verifikasi admin" };
    const results = await Promise.all([review(leave.id, decision), review(leave.id, decision)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    const [record] = await sql`SELECT * FROM attendance_records WHERE user_id = ${hoisted.memberId} AND meeting_id = ${meetingIds[2]}`;
    expect(record.status).toBe("late");
    expect(record.checkin_method).toBe("manual");
    expect(record.checked_in_at).toBeTruthy();
    expect(await sql`SELECT id FROM audit_logs WHERE action = 'attendance.corrected' AND entity_id = ${record.id}`).toHaveLength(1);
  });
});
