import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { Errors } from "@/server/errors";
import { validateMeetingSchedule } from "@/lib/meeting-schedule";
import { assertMeetingDate, assertMeetingTimes, jakartaDateTime } from "@/server/time";
import { assertParticipantsExist, createMeetingRecord, getMeetingDto } from "@/server/meetings";

const schema = z.object({
  title: z.string().trim().min(3, "Nama pertemuan minimal 3 karakter.").max(160),
  description: z.string().trim().max(400).optional(),
  location: z.string().trim().max(120).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal pertemuan."),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  checkinOpenTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  checkinCloseTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  lateAfterTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  countsForStreak: z.boolean(),
  participantIds: z.array(z.string().min(1)).min(1, "Pilih minimal 1 peserta."),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const dto = await readJson(request, schema);
    assertMeetingDate(dto.date);

    const startsAt = jakartaDateTime(dto.date, dto.startTime);
    const endsAt = jakartaDateTime(dto.date, dto.endTime);
    const checkinOpensAt = jakartaDateTime(dto.date, dto.checkinOpenTime);
    const checkinClosesAt = jakartaDateTime(dto.date, dto.checkinCloseTime);
    const lateAfter = jakartaDateTime(dto.date, dto.lateAfterTime);

    const scheduleErrors = validateMeetingSchedule({
      date: dto.date,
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
      startsAt,
      endsAt,
      checkinOpensAt,
      checkinClosesAt,
      lateAfter,
      date: dto.date,
    });

    await assertParticipantsExist(dto.participantIds);

    const meetingId = await createMeetingRecord({
      seriesId: null,
      title: dto.title,
      description: dto.description ?? null,
      location: dto.location ?? null,
      startsAt,
      endsAt,
      checkinOpensAt,
      checkinClosesAt,
      lateAfter,
      countsForStreak: dto.countsForStreak,
      participantIds: dto.participantIds,
      createdBy: actor.userId,
    });

    const meeting = await getMeetingDto(meetingId);
    return NextResponse.json(meeting, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
