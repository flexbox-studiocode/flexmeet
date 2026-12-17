import "server-only";
import { and, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  attendanceSessions,
  meetingParticipants,
  meetingSeries,
  meetings,
  memberProfiles,
  user,
} from "@/lib/db/schema";
import type { Meeting } from "@/lib/types";
import { buildMeetings } from "@/server/serialize";
import type { Transaction } from "@/server/meeting-lock";
import { Errors } from "@/server/errors";

export interface NewMeetingInput {
  seriesId?: string | null;
  title: string;
  description?: string | null;
  location?: string | null;
  startsAt: Date;
  endsAt: Date;
  checkinOpensAt: Date;
  checkinClosesAt: Date;
  lateAfter: Date;
  countsForStreak: boolean;
  participantIds: string[];
  createdBy: string;
}

/** Validate that every participant id maps to an active/non-archived member. */
export async function assertParticipantsExist(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = getDb();
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
    .where(
      and(
        inArray(user.id, ids),
        ne(user.role, "admin"),
        or(isNull(memberProfiles.accountStatus), ne(memberProfiles.accountStatus, "archived"))
      )
    );
  if (rows.length !== new Set(ids).size) {
    throw Errors.validation(
      "Salah satu peserta tidak ditemukan, sudah diarsipkan, atau bukan anggota."
    );
  }
}

/** Insert a meeting with its participants and a not-open attendance session. */
export function createMeetingRecord(input: NewMeetingInput, tx?: Transaction): Promise<string> {
  return tx ? insertMeeting(tx, input) : getDb().transaction((transaction) => insertMeeting(transaction, input));
}

async function insertMeeting(tx: Transaction, input: NewMeetingInput): Promise<string> {
  const [meeting] = await tx
    .insert(meetings)
    .values({
      seriesId: input.seriesId ?? null,
      title: input.title,
      description: input.description ?? null,
      location: input.location ?? null,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      checkinOpensAt: input.checkinOpensAt,
      checkinClosesAt: input.checkinClosesAt,
      lateAfter: input.lateAfter,
      countsForStreak: input.countsForStreak,
      status: "scheduled",
      createdBy: input.createdBy,
    })
    .returning({ id: meetings.id });

  if (input.participantIds.length > 0) {
    // De-duplicate so a repeated id cannot violate the unique index.
    const uniqueIds = [...new Set(input.participantIds)];
    await tx.insert(meetingParticipants).values(
      uniqueIds.map((userId) => ({
        meetingId: meeting.id,
        userId,
        addedBy: input.createdBy,
      }))
    );
  }

  await tx.insert(attendanceSessions).values({
    meetingId: meeting.id,
    status: "not_open",
    checkinOpensAt: input.checkinOpensAt,
    checkinClosesAt: input.checkinClosesAt,
    lateAfter: input.lateAfter,
  });

  return meeting.id;
}

export async function getMeetingDto(meetingId: string): Promise<Meeting> {
  const db = getDb();
  const [row] = await db.select().from(meetings).where(eq(meetings.id, meetingId)).limit(1);
  if (!row) throw Errors.notFound("Pertemuan tidak ditemukan.");
  const participants = await db
    .select()
    .from(meetingParticipants)
    .where(eq(meetingParticipants.meetingId, meetingId));
  const series = row.seriesId
    ? await db.select().from(meetingSeries).where(eq(meetingSeries.id, row.seriesId))
    : [];
  return buildMeetings([row], participants, series)[0]!;
}
