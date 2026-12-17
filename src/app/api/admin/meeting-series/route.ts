import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { meetingSeries } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { assertParticipantsExist, createMeetingRecord, getMeetingDto } from "@/server/meetings";
import { generateRecurringOccurrences } from "@/lib/recurrence";
import { validateMeetingSchedule } from "@/lib/meeting-schedule";
import {
  DEFAULT_TIMEZONE,
  assertMeetingDate,
  assertMeetingTimes,
  jakartaDateTime,
} from "@/server/time";
import { buildSeries } from "@/server/serialize";
import { Errors } from "@/server/errors";

const hhmm = /^\d{2}:\d{2}$/;
const ymd = /^\d{4}-\d{2}-\d{2}$/;

const schema = z.object({
  title: z.string().trim().min(3, "Nama pertemuan minimal 3 karakter.").max(160),
  description: z.string().trim().max(400).optional(),
  location: z.string().trim().max(120).optional(),
  frequency: z.enum(["weekly", "monthly"]),
  interval: z.number().int().min(1).max(12),
  startDate: z.string().regex(ymd, "Pilih tanggal mulai."),
  endDate: z.string().date("Tanggal akhir tidak valid.").optional(),
  startTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  endTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  checkinOpenTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  checkinCloseTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  lateAfterTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  countsForStreak: z.boolean(),
  participantIds: z.array(z.string().min(1)).min(1, "Pilih minimal 1 peserta."),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const dto = await readJson(request, schema);
    assertMeetingDate(dto.startDate);
    if (dto.endDate && dto.endDate < dto.startDate) {
      throw Errors.invalidDateRange();
    }
    const scheduleErrors = validateMeetingSchedule({
      date: dto.startDate,
      startTime: dto.startTime,
      endTime: dto.endTime,
      checkinOpenTime: dto.checkinOpenTime,
      checkinCloseTime: dto.checkinCloseTime,
      lateAfterTime: dto.lateAfterTime,
    });
    const firstScheduleError = Object.values(scheduleErrors).find(
      (message): message is string => typeof message === "string"
    );
    if (firstScheduleError) throw Errors.validation(firstScheduleError);

    assertMeetingTimes({
      startsAt: jakartaDateTime(dto.startDate, dto.startTime),
      endsAt: jakartaDateTime(dto.startDate, dto.endTime),
      checkinOpensAt: jakartaDateTime(dto.startDate, dto.checkinOpenTime),
      checkinClosesAt: jakartaDateTime(dto.startDate, dto.checkinCloseTime),
      lateAfter: jakartaDateTime(dto.startDate, dto.lateAfterTime),
      date: dto.startDate,
    });
    await assertParticipantsExist(dto.participantIds);

    const occurrences = generateRecurringOccurrences({
      startDate: dto.startDate,
      endDate: dto.endDate,
      frequency: dto.frequency,
      interval: dto.interval,
      startTime: dto.startTime,
      endTime: dto.endTime,
      checkinOpenTime: dto.checkinOpenTime,
      checkinCloseTime: dto.checkinCloseTime,
      lateAfterTime: dto.lateAfterTime,
      participantCount: dto.participantIds.length,
      maxOccurrences: 8,
    });
    if (occurrences.length === 0) {
      throw Errors.validation("Rentang tanggal tidak menghasilkan jadwal pertemuan.");
    }

    const db = getDb();
    const startMs = jakartaDateTime(dto.startDate, dto.startTime).getTime();
    const durationMinutes = Math.max(
      1,
      Math.round(
        (jakartaDateTime(dto.startDate, dto.endTime).getTime() - startMs) /
          60_000
      )
    );
    const defaultCheckinLeadMinutes = Math.max(
      0,
      Math.round(
        (startMs - jakartaDateTime(dto.startDate, dto.checkinOpenTime).getTime()) /
          60_000
      )
    );
    const defaultCheckinCloseMinutes = Math.max(
      0,
      Math.round(
        (jakartaDateTime(dto.startDate, dto.checkinCloseTime).getTime() - startMs) /
          60_000
      )
    );
    const defaultLateAfterMinutes = Math.max(
      0,
      Math.round(
        (jakartaDateTime(dto.startDate, dto.lateAfterTime).getTime() - startMs) /
          60_000
      )
    );
    // A series and all its dated meetings, rosters and sessions commit together.
    const { seriesRow, meetingIds } = await db.transaction(async (tx) => {
      const [seriesRow] = await tx
        .insert(meetingSeries)
        .values({
          title: dto.title,
          description: dto.description ?? null,
          location: dto.location ?? null,
          timezone: DEFAULT_TIMEZONE,
          recurrenceRule: {
            frequency: dto.frequency,
            interval: dto.interval,
            startDate: dto.startDate,
            endDate: dto.endDate,
          },
          defaultStartTime: dto.startTime,
          durationMinutes,
          defaultCheckinLeadMinutes,
          defaultCheckinCloseMinutes,
          defaultLateAfterMinutes,
          countsForStreak: dto.countsForStreak,
          status: "active",
          createdBy: actor.userId,
        })
        .returning();

      const meetingIds: string[] = [];
      for (const occ of occurrences) {
        const id = await createMeetingRecord({
          seriesId: seriesRow.id,
          title: dto.title,
          description: dto.description ?? null,
          location: dto.location ?? null,
          startsAt: new Date(occ.startsAtIso),
          endsAt: new Date(occ.endsAtIso),
          checkinOpensAt: new Date(occ.checkinOpensAtIso),
          checkinClosesAt: new Date(occ.checkinClosesAtIso),
          lateAfter: new Date(occ.lateAfterIso),
          countsForStreak: dto.countsForStreak,
          participantIds: dto.participantIds,
          createdBy: actor.userId,
        }, tx);
        meetingIds.push(id);
      }
      return { seriesRow, meetingIds };
    });

    const createdMeetings = await Promise.all(meetingIds.map(getMeetingDto));

    return NextResponse.json(
      {
        series: buildSeries([seriesRow])[0],
        meetings: createdMeetings,
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
