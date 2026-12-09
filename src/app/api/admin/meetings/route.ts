import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { jakartaDateTime } from "@/server/time";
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
  participantIds: z.array(z.string().min(1)).default([]),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const dto = await readJson(request, schema);

    const startsAt = jakartaDateTime(dto.date, dto.startTime);
    const endsAt = jakartaDateTime(dto.date, dto.endTime);
    const checkinOpensAt = jakartaDateTime(dto.date, dto.checkinOpenTime);
    const checkinClosesAt = jakartaDateTime(dto.date, dto.checkinCloseTime);
    const lateAfter = jakartaDateTime(dto.date, dto.lateAfterTime);

    if (endsAt <= startsAt) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", message: "Waktu selesai harus setelah waktu mulai." },
        { status: 422 }
      );
    }
    if (checkinClosesAt <= checkinOpensAt) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", message: "Waktu tutup check-in harus setelah waktu buka." },
        { status: 422 }
      );
    }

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
