import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { meetingSeries } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { assertParticipantsExist, createMeetingRecord, getMeetingDto } from "@/server/meetings";
import { generateRecurringOccurrences } from "@/lib/recurrence";
import { DEFAULT_TIMEZONE } from "@/server/time";
import { buildSeries } from "@/server/serialize";

const hhmm = /^\d{2}:\d{2}$/;
const ymd = /^\d{4}-\d{2}-\d{2}$/;

const schema = z.object({
  title: z.string().trim().min(3, "Nama pertemuan minimal 3 karakter.").max(160),
  description: z.string().trim().max(400).optional(),
  location: z.string().trim().max(120).optional(),
  frequency: z.enum(["weekly", "monthly"]),
  interval: z.number().int().min(1).max(12),
  startDate: z.string().regex(ymd, "Pilih tanggal mulai."),
  endDate: z.string().regex(ymd).optional(),
  startTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  endTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  checkinOpenTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  checkinCloseTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  lateAfterTime: z.string().regex(hhmm, "Format waktu HH:MM."),
  countsForStreak: z.boolean(),
  participantIds: z.array(z.string().min(1)).default([]),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const dto = await readJson(request, schema);
    await assertParticipantsExist(dto.participantIds);

    const db = getDb();
    const [seriesRow] = await db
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
        durationMinutes: 60,
        countsForStreak: dto.countsForStreak,
        status: "active",
        createdBy: actor.userId,
      })
      .returning();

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
      });
      meetingIds.push(id);
    }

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
