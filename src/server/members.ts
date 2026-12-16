import "server-only";
import { and, eq, ne, sql } from "drizzle-orm";
import type { getDb } from "@/lib/db";
import {
  attendanceRecords,
  leaveRequests,
  meetingParticipants,
  memberStreaks,
  memberProfiles,
  user,
} from "@/lib/db/schema";
import { Errors } from "./errors";
import type { Actor } from "./http";

export type Db = ReturnType<typeof getDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type MemberDb = Db | Tx;

export interface MemberTarget {
  id: string;
  name: string;
  email: string;
  role: string | null;
  banned: boolean | null;
  accountStatus: "invited" | "active" | "suspended" | "archived";
  memberCode: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Load a user + profile and enforce the member-management boundary: a member
 * endpoint may only ever touch a non-admin account. Admin accounts are guarded
 * elsewhere (self-suspend) and are out of scope for member CRUD.
 */
export async function loadManageableMember(
  db: MemberDb,
  id: string
): Promise<MemberTarget> {
  const [row] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      banned: user.banned,
      accountStatus: memberProfiles.accountStatus,
      memberCode: memberProfiles.memberCode,
      archivedAt: memberProfiles.archivedAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    })
    .from(user)
    .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
    .where(eq(user.id, id))
    .limit(1);

  if (!row) throw Errors.notFound("Anggota tidak ditemukan.");
  if (row.role === "admin") {
    throw Errors.forbidden("Akun admin tidak dapat dikelola melalui pengelolaan anggota.");
  }
  return {
    ...row,
    accountStatus: row.accountStatus ?? "active",
  };
}

/** Admin can never suspend/archive/delete their own account from these tools. */
export function assertNotSelf(actor: Actor, targetId: string): void {
  if (actor.userId === targetId) {
    throw Errors.conflict(
      "SELF_SUSPEND_NOT_ALLOWED",
      "Admin tidak boleh menanggalkan hak akses dirinya sendiri."
    );
  }
}

/**
 * Member code uniqueness is case-insensitive and must not collide with any
 * account email. Runs inside a transaction and takes the same advisory lock as
 * member creation so two concurrent edits cannot both pass the check.
 */
export async function assertMemberCodeAvailable(
  tx: Tx,
  rawCode: string | null,
  excludeUserId: string
): Promise<void> {
  if (!rawCode) return;
  const normalized = rawCode.toLowerCase();
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${normalized}, 0))`
  );
  const [dupe] = await tx
    .select({ id: user.id })
    .from(user)
    .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
    .where(
      and(
        ne(user.id, excludeUserId),
        sql`lower(${user.email}) = ${normalized} or lower(${memberProfiles.memberCode}) = ${normalized}`
      )
    )
    .limit(1);
  if (dupe) {
    throw Errors.conflict(
      "MEMBER_CODE_TAKEN",
      "Kode anggota tersebut sudah digunakan."
    );
  }
}

export interface MemberHistoryCounts {
  attendance: number;
  leave: number;
  participants: number;
  streaks: number;
}

/** Business history that must never be destroyed by a hard delete. */
export async function memberHistoryCounts(
  db: MemberDb,
  userId: string
): Promise<MemberHistoryCounts> {
  const [[attendance], [leave], [participants], [streaks]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(attendanceRecords)
      .where(eq(attendanceRecords.userId, userId)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(leaveRequests)
      .where(eq(leaveRequests.userId, userId)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(meetingParticipants)
      .where(eq(meetingParticipants.userId, userId)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(memberStreaks)
      .where(eq(memberStreaks.userId, userId)),
  ]);
  return {
    attendance: attendance?.n ?? 0,
    leave: leave?.n ?? 0,
    participants: participants?.n ?? 0,
    streaks: streaks?.n ?? 0,
  };
}

export function hasBusinessHistory(counts: MemberHistoryCounts): boolean {
  return (
    counts.attendance > 0 ||
    counts.leave > 0 ||
    counts.participants > 0 ||
    counts.streaks > 0
  );
}
