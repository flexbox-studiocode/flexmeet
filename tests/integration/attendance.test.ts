import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { closeDueMeetings } from "@/server/closure";

/**
 * Real-PostgreSQL integration for the attendance session lifecycle:
 * open -> QR + backup token issued server-side -> check-in via QR and via
 * token -> duplicate guard -> QR rotation revokes the old credential ->
 * close finalizes records -> completed meetings stay read-only.
 *
 * Runs only with a migrated database (see docs/TESTING_REPORT.md).
 */
const dbUrl = process.env.DATABASE_URL;
const sqlUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const suite = dbUrl && sqlUrl ? describe : describe.skip;

const hoisted = vi.hoisted(() => ({
  run: Math.random().toString(16).slice(2, 8),
  adminId: "",
  memberA: "",
  memberB: "",
  outsider: "",
  actor: null as null | { userId: string; role: "admin" | "member" },
}));

vi.mock("@/server/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http")>();
  const asActor = (userId: string, role: "admin" | "member") => ({
    userId,
    name: role === "admin" ? "Admin Uji" : "Anggota Uji",
    email: `${userId}@test.local`,
    role,
    accountStatus: "active" as const,
    memberCode: null,
    authenticatedAt: new Date().toISOString(),
  });
  return {
    ...actual,
    requireAdmin: async () => asActor(hoisted.adminId, "admin"),
    getActor: async () => {
      const actor = hoisted.actor;
      if (!actor) throw new Error("test actor not set");
      return asActor(actor.userId, actor.role);
    },
  };
});

type PostHandler = (request: Request) => Promise<Response>;
type ActionHandler = (
  request: Request,
  ctx: { params: Promise<{ id: string; action: string[] }> }
) => Promise<Response>;

suite("Attendance session lifecycle (integrasi PostgreSQL)", () => {
  const sql = postgres(sqlUrl as string, { max: 2, prepare: false, onnotice: () => {} });
  const run = hoisted.run;
  hoisted.adminId = `att-admin-${Date.now()}-${run}`;
  hoisted.memberA = `att-member-a-${Date.now()}-${run}`;
  hoisted.memberB = `att-member-b-${Date.now()}-${run}`;
  hoisted.outsider = `att-outsider-${Date.now()}-${run}`;

  let SESSION_ACTION: ActionHandler;
  let CHECKIN_QR: PostHandler;
  let CHECKIN_TOKEN: PostHandler;

  const createdMeetingIds: string[] = [];

  const createMeeting = async (status = "scheduled") => {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO meetings (
        title, description, starts_at, ends_at,
        checkin_opens_at, checkin_closes_at, late_after,
        counts_for_streak, status, created_by
      ) VALUES (
        ${`Absensi ${run}`}, 'Uji siklus absensi',
        now() - interval '5 minutes', now() + interval '40 minutes',
        now() - interval '5 minutes', now() + interval '30 minutes',
        now() + interval '5 minutes',
        true, ${status}, ${hoisted.adminId}
      ) RETURNING id
    `;
    createdMeetingIds.push(row.id);
    for (const userId of [hoisted.memberA, hoisted.memberB]) {
      await sql`
        INSERT INTO meeting_participants (meeting_id, user_id, added_by)
        VALUES (${row.id}, ${userId}, ${hoisted.adminId})
      `;
    }
    return row.id;
  };

  const open = (meetingId: string, body: Record<string, unknown> = {}) => {
    const now = Date.now();
    const payload = {
      checkinOpensAt: new Date(now - 60_000).toISOString(),
      checkinClosesAt: new Date(now + 30 * 60_000).toISOString(),
      lateAfter: new Date(now + 5 * 60_000).toISOString(),
      qrExpiresAt: new Date(now + 30 * 60_000).toISOString(),
      ...body,
    };
    return SESSION_ACTION(
      new Request(`http://localhost:3000/api/admin/meetings/${meetingId}/session/open`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
      { params: Promise.resolve({ id: meetingId, action: ["open"] }) }
    );
  };

  const act = (meetingId: string, action: string[]) =>
    SESSION_ACTION(
      new Request(
        `http://localhost:3000/api/admin/meetings/${meetingId}/session/${action.join("/")}`,
        { method: "POST" }
      ),
      { params: Promise.resolve({ id: meetingId, action }) }
    );

  const checkin = (
    handler: PostHandler,
    path: string,
    body: Record<string, unknown>
  ) =>
    handler(
      new Request(`http://localhost:3000${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    );

  beforeAll(async () => {
    for (const [id, role] of [
      [hoisted.adminId, "admin"],
      [hoisted.memberA, "member"],
      [hoisted.memberB, "member"],
      [hoisted.outsider, "member"],
    ] as const) {
      await sql`
        INSERT INTO "user" (id, name, email, "email_verified", role, banned)
        VALUES (${id}, ${role === "admin" ? "Admin Uji" : "Anggota Uji"},
                ${`${id}@test.local`}, true, ${role}, false)
      `;
      if (role === "member") {
        await sql`
          INSERT INTO member_profiles ("user_id", "member_code", "account_status")
          VALUES (${id}, ${`MP-${id.slice(4, 15)}`}, 'active')
        `;
      }
    }
    ({ POST: SESSION_ACTION } = (await import(
      "@/app/api/admin/meetings/[id]/session/[...action]/route"
    )) as { POST: ActionHandler });
    ({ POST: CHECKIN_QR } = (await import(
      "@/app/api/attendance/check-in/qr/route"
    )) as { POST: PostHandler });
    ({ POST: CHECKIN_TOKEN } = (await import(
      "@/app/api/attendance/check-in/token/route"
    )) as { POST: PostHandler });
  });

  afterAll(async () => {
    const users = [hoisted.adminId, hoisted.memberA, hoisted.memberB, hoisted.outsider];
    if (createdMeetingIds.length > 0) {
      const sessionIds = (
        await sql<{ id: string }[]>`
          SELECT id FROM attendance_sessions WHERE meeting_id = ANY(${createdMeetingIds})
        `
      ).map((r) => r.id);
      if (sessionIds.length > 0) {
        await sql`DELETE FROM attendance_code_attempts WHERE session_id = ANY(${sessionIds})`;
        await sql`DELETE FROM attendance_codes WHERE session_id = ANY(${sessionIds})`;
      }
      await sql`DELETE FROM attendance_records WHERE meeting_id = ANY(${createdMeetingIds})`;
      await sql`DELETE FROM attendance_sessions WHERE meeting_id = ANY(${createdMeetingIds})`;
      await sql`
        DELETE FROM audit_logs
         WHERE meeting_id = ANY(${createdMeetingIds}) OR entity_id = ANY(${createdMeetingIds})
      `;
      await sql`DELETE FROM meetings WHERE id = ANY(${createdMeetingIds})`;
    }
    await sql`DELETE FROM member_profiles WHERE user_id = ANY(${users})`;
    await sql`
      DELETE FROM audit_logs WHERE actor_id = ANY(${users}) OR entity_id = ANY(${users})
    `;
    await sql`DELETE FROM "user" WHERE id = ANY(${users})`;
    await sql.end({ timeout: 5 });
  });

  it("opens a scheduled meeting and issues QR + backup token server-side", async () => {
    const meetingId = await createMeeting();
    const res = await open(meetingId);
    expect(res.status).toBe(200);
    const session = await res.json();
    expect(session.status).toBe("open");
    expect(session.qrCodeValue).toMatch(/^FLEXBOX-QR-/);
    expect(typeof session.backupToken).toBe("string");
    expect(session.backupToken.length).toBeGreaterThanOrEqual(6);

    const [meeting] = await sql<{ status: string }[]>`
      SELECT status FROM meetings WHERE id = ${meetingId}
    `;
    expect(meeting.status).toBe("ongoing");
  });

  it("rejects an invalid window and overnight windows (422)", async () => {
    const meetingId = await createMeeting();
    const now = Date.now();
    const closed = await open(meetingId, {
      checkinOpensAt: new Date(now + 10 * 60_000).toISOString(),
      checkinClosesAt: new Date(now + 60_000).toISOString(),
    });
    expect(closed.status).toBe(422);

    const overnight = await open(meetingId, {
      checkinOpensAt: new Date(now).toISOString(),
      checkinClosesAt: new Date(now + 23 * 60 * 60_000).toISOString(),
      lateAfter: new Date(now + 60_000).toISOString(),
    });
    expect(overnight.status).toBe(422);
  });

  it("checks in via QR, blocks the duplicate, and honours the token flow", async () => {
    const meetingId = await createMeeting();
    const session = await (await open(meetingId)).json();
    const qr = session.qrCodeValue as string;
    const token = session.backupToken as string;

    hoisted.actor = { userId: hoisted.memberA, role: "member" };
    const qrRes = await checkin(CHECKIN_QR, "/api/attendance/check-in/qr", {
      qrCredential: qr,
    });
    expect(qrRes.status).toBe(200);
    const qrBody = await qrRes.json();
    expect(qrBody.meeting.participantIds).toEqual([hoisted.memberA]);
    expect(qrBody.record.status).toBe("present");
    expect(qrBody.record.checkinMethod).toBe("qr");

    const dupRes = await checkin(CHECKIN_TOKEN, "/api/attendance/check-in/token", {
      token,
    });
    expect(dupRes.status).toBe(409);
    expect((await dupRes.json()).code).toBe("ALREADY_CHECKED_IN");

    hoisted.actor = { userId: hoisted.memberB, role: "member" };
    const tokenRes = await checkin(CHECKIN_TOKEN, "/api/attendance/check-in/token", {
      token,
    });
    expect(tokenRes.status).toBe(200);
    const tokenBody = await tokenRes.json();
    expect(tokenBody.record.status).toBe("present");
    expect(tokenBody.record.checkinMethod).toBe("token");

    // A wrong token is rejected without touching another member's record
    const wrongRes = await checkin(CHECKIN_TOKEN, "/api/attendance/check-in/token", {
      token: "00000000",
    });
    expect(wrongRes.status).toBe(400);
    expect((await wrongRes.json()).code).toBe("TOKEN_INVALID");
  });

  it("rejects a non-participant (403) and prevents double records per meeting", async () => {
    const meetingId = await createMeeting();
    const session = await (await open(meetingId)).json();

    hoisted.actor = { userId: hoisted.outsider, role: "member" };
    const res = await checkin(CHECKIN_QR, "/api/attendance/check-in/qr", {
      qrCredential: session.qrCodeValue,
    });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("NOT_PARTICIPANT");

    const [{ count }] = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM attendance_records WHERE meeting_id = ${meetingId}
    `;
    expect(count).toBe(0);
  });

  it("revokes the previous QR when it is regenerated", async () => {
    const meetingId = await createMeeting();
    const first = await (await open(meetingId)).json();
    const staleQr = first.qrCodeValue as string;

    const rotated = await (await act(meetingId, ["qr", "regenerate"])).json();
    expect(rotated.qrCodeValue).not.toBe(staleQr);

    hoisted.actor = { userId: hoisted.memberA, role: "member" };
    const stale = await checkin(CHECKIN_QR, "/api/attendance/check-in/qr", {
      qrCredential: staleQr,
    });
    expect(stale.status).toBe(410);
    expect((await stale.json()).code).toBe("TOKEN_EXPIRED");

    const fresh = await checkin(CHECKIN_QR, "/api/attendance/check-in/qr", {
      qrCredential: rotated.qrCodeValue,
    });
    expect(fresh.status).toBe(200);
  });

  it("closes once, finalizes missing participants, and blocks reopening", async () => {
    const meetingId = await createMeeting();
    const session = await (await open(meetingId)).json();
    const qr = session.qrCodeValue as string;

    // memberA checks in, memberB stays out; both must end with a record.
    hoisted.actor = { userId: hoisted.memberA, role: "member" };
    await checkin(CHECKIN_QR, "/api/attendance/check-in/qr", { qrCredential: qr });

    const closed = await act(meetingId, ["close"]);
    expect(closed.status).toBe(200);
    const closedBody = await closed.json();
    expect(closedBody.status).toBe("closed");
    expect(closedBody.qrCodeValue).toBeNull();
    expect(closedBody.backupToken).toBeNull();

    const [{ count }] = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM attendance_records WHERE meeting_id = ${meetingId}
    `;
    expect(count).toBe(2);

    const [meeting] = await sql<{ status: string }[]>`
      SELECT status FROM meetings WHERE id = ${meetingId}
    `;
    expect(meeting.status).toBe("completed");

    // Completed meetings cannot be reopened; a second close conflicts.
    const reopen = await open(meetingId);
    expect(reopen.status).toBe(409);
    expect((await reopen.json()).code).toBe("MEETING_NOT_OPENABLE");

    const reclose = await act(meetingId, ["close"]);
    expect(reclose.status).toBe(409);
    expect((await reclose.json()).code).toBe("SESSION_CLOSED");
  });

  it("treats a cancelled meeting as not openable", async () => {
    const meetingId = await createMeeting("cancelled");
    const res = await open(meetingId);
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("MEETING_NOT_OPENABLE");
  });

  it("rejects outliving QR and post-meeting windows", async () => {
    const id = await createMeeting();
    const future = new Date(Date.now() + 60 * 60_000).toISOString();
    expect((await open(id, { qrExpiresAt: future })).status).toBe(422);
    expect((await open(id, { checkinClosesAt: future })).status).toBe(422);
  });

  it("blocks duplicate submissions against a pre-existing leave row", async () => {
    const id = await createMeeting();
    const session = await (await open(id)).json();
    await sql`INSERT INTO attendance_records (meeting_id, user_id, status)
      VALUES (${id}, ${hoisted.memberB}, 'excused')`;
    hoisted.actor = { userId: hoisted.memberB, role: "member" };
    const results = await Promise.all([
      checkin(CHECKIN_QR, "/api/attendance/check-in/qr", { qrCredential: session.qrCodeValue }),
      checkin(CHECKIN_TOKEN, "/api/attendance/check-in/token", { token: session.backupToken }),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    const attempts = await sql`SELECT id FROM attendance_code_attempts
      WHERE session_id = ${session.id} AND succeeded`;
    expect(attempts).toHaveLength(1);
  });

  it("enforces a shortened meeting before a worker tick and finalizes exactly once", async () => {
    const id = await createMeeting();
    const session = await (await open(id)).json();
    await closeDueMeetings(id);
    const [active] = await sql`SELECT status FROM meetings WHERE id = ${id}`;
    expect(active.status).toBe("ongoing");

    await sql`UPDATE meetings SET ends_at = now() - interval '1 second' WHERE id = ${id}`;
    hoisted.actor = { userId: hoisted.memberB, role: "member" };
    const rejected = await checkin(CHECKIN_QR, "/api/attendance/check-in/qr", {
      qrCredential: session.qrCodeValue,
    });
    expect(rejected.status).toBe(409);
    expect((await rejected.json()).code).toBe("SESSION_CLOSED");
    expect((await act(id, ["qr", "regenerate"])).status).toBe(409);
    await Promise.all([closeDueMeetings(id), closeDueMeetings(id)]);
    const [closed] = await sql`SELECT m.status, s.status AS session,
      s.closed_by, s.closed_at, m.ends_at FROM meetings m JOIN attendance_sessions s
      ON s.meeting_id = m.id WHERE m.id = ${id}`;
    expect(closed).toMatchObject({ status: "completed", session: "closed", closed_by: null });
    expect(closed.closed_at).toEqual(closed.ends_at);
    expect(await sql`SELECT id FROM attendance_codes WHERE session_id = ${session.id}
      AND revoked_at IS NULL`).toHaveLength(0);
    expect(await sql`SELECT id FROM attendance_records WHERE meeting_id = ${id}
      AND status = 'absent'`).toHaveLength(2);
    expect(await sql`SELECT id FROM audit_logs WHERE meeting_id = ${id}
      AND action = 'session.auto_closed'`).toHaveLength(1);
  });

  it("closes early attendance independently, respecting period and individual leaves", async () => {
    const id = await createMeeting();
    await open(id);
    await sql`INSERT INTO leave_requests (request_type, user_id, start_date, end_date, reason, status)
      SELECT 'period', ${hoisted.memberA}, (starts_at AT TIME ZONE 'Asia/Jakarta')::date,
        (starts_at AT TIME ZONE 'Asia/Jakarta')::date, 'Periode', 'approved'
      FROM meetings WHERE id = ${id}`;
    await sql`INSERT INTO leave_requests (meeting_id, user_id, reason)
      VALUES (${id}, ${hoisted.memberB}, 'Izin')`;
    await sql`UPDATE attendance_sessions SET checkin_closes_at = now() WHERE meeting_id = ${id}`;
    await closeDueMeetings(id);
    const [current] = await sql`SELECT m.status, s.status AS session FROM meetings m
      JOIN attendance_sessions s ON s.meeting_id = m.id WHERE m.id = ${id}`;
    expect(current).toMatchObject({ status: "ongoing", session: "closed" });
    expect((await open(id)).status).toBe(409);
    const records = await sql`SELECT status FROM attendance_records WHERE meeting_id = ${id}`;
    expect(records.map((row) => row.status).sort()).toEqual(["excused", "pending_review"]);
    await sql`UPDATE meetings SET ends_at = now() WHERE id = ${id}`;
    await closeDueMeetings(id);
    const [completed] = await sql`SELECT status FROM meetings WHERE id = ${id}`;
    expect(completed.status).toBe("completed");
  });

  it("retains never-opened history without inventing absences", async () => {
    const id = await createMeeting();
    await sql`UPDATE meetings SET ends_at = now() WHERE id = ${id}`;
    await sql`INSERT INTO attendance_sessions (meeting_id, checkin_opens_at, checkin_closes_at, late_after)
      SELECT id, checkin_opens_at, checkin_closes_at, late_after FROM meetings WHERE id = ${id}`;
    await closeDueMeetings(id);
    const [closed] = await sql`SELECT m.status, s.status AS session FROM meetings m
      JOIN attendance_sessions s ON s.meeting_id = m.id WHERE m.id = ${id}`;
    expect(closed).toMatchObject({ status: "completed", session: "closed" });
    expect(await sql`SELECT id FROM attendance_records WHERE meeting_id = ${id}`).toHaveLength(0);
  });
});
