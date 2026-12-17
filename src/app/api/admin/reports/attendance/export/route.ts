import "server-only";
import { NextResponse } from "next/server";
import { requireAdmin, errorResponse, parseWith } from "@/server/http";
import { buildAttendanceReport, reportQuery, wibDate } from "@/server/attendance-report";
import { buildXlsx, type SheetSpec } from "@/server/xlsx";
import { attendanceStatusLabel, checkinMethodLabel } from "@/lib/format";

/**
 * Excel has no timezone concept, so store the WIB wall-clock in the UTC fields:
 * the rendered `yyyy-mm-dd hh:mm` then matches Asia/Jakarta.
 */
function wibDateTime(iso: string): Date {
  return new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000);
}

function accountStatusLabel(status: string): string {
  switch (status) {
    case "active":
      return "Aktif";
    case "invited":
      return "Diundang";
    case "suspended":
      return "Ditangguhkan";
    case "archived":
      return "Diarsipkan";
    default:
      return status;
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    await requireAdmin(request);
    const { searchParams } = new URL(request.url);
    const query = parseWith(reportQuery, Object.fromEntries(searchParams.entries()));

    const report = await buildAttendanceReport({
      start: query.start,
      end: query.end,
      memberId: query.memberId,
      meetingId: query.meetingId,
      status: query.status && query.status !== "all" ? query.status : undefined,
      accountStatus:
        query.accountStatus && query.accountStatus !== "all"
          ? query.accountStatus
          : undefined,
      q: query.q,
    });

    const period =
      query.start || query.end
        ? `${query.start ?? "awal"} s/d ${query.end ?? "sekarang"}`
        : "Semua periode";
    const exportedAtWib = wibDateTime(report.generatedAt);
    const title = `FlexBox FlexMeet — Rekap Kehadiran · Periode ${period} · Ekspor ${
      exportedAtWib.toISOString().slice(0, 16).replace("T", " ")
    } WIB`;

    const memberSheet: SheetSpec = {
      name: "Ringkasan Anggota",
      title,
      columns: [
        { header: "Nama", width: 26 },
        { header: "Kode Anggota", width: 16 },
        { header: "Status Akun", width: 14 },
        { header: "Wajib Hadir", width: 12 },
        { header: "Hadir", width: 8 },
        { header: "Terlambat", width: 11 },
        { header: "Izin", width: 8 },
        { header: "Tidak Hadir", width: 12 },
        { header: "Tinjauan", width: 14 },
        { header: "Belum Difinalisasi", width: 21 },
        { header: "Persentase", width: 12 },
      ],
      rows: report.members.map((row) => [
        row.name,
        row.memberCode ?? "—",
        accountStatusLabel(row.accountStatus),
        row.requiredMeetings,
        row.present,
        row.late,
        row.excused,
        row.absent,
        row.pendingReview,
        row.openMeetings,
        row.attendanceRate / 100,
      ]),
      freezeHeader: true,
      autoFilter: true,
      percentColumns: [10],
    };

    const detailSheet: SheetSpec = {
      name: "Detail Kehadiran",
      title,
      columns: [
        { header: "Nama", width: 26 },
        { header: "Kode Anggota", width: 16 },
        { header: "Pertemuan", width: 32 },
        { header: "Jadwal (WIB)", width: 21 },
        { header: "Check-in (WIB)", width: 21 },
        { header: "Metode", width: 12 },
        { header: "Status", width: 20 },
        { header: "Catatan Koreksi", width: 30 },
      ],
      rows: report.attendance.map((row) => [
        row.userName,
        row.memberCode ?? "—",
        row.meetingTitle,
        wibDateTime(row.meetingStartsAt),
        row.checkedInAt ? wibDateTime(row.checkedInAt) : "—",
        checkinMethodLabel(row.checkinMethod),
        row.status
          ? attendanceStatusLabel(row.status, "admin")
          : "Belum difinalisasi",
        row.correctionNote ?? "—",
      ]),
      freezeHeader: true,
      autoFilter: true,
      dateColumns: [3, 4],
    };

    const statsSheet: SheetSpec = {
      name: "Statistik Pertemuan",
      title,
      columns: [
        { header: "Pertemuan", width: 32 },
        { header: "Jadwal (WIB)", width: 21 },
        { header: "Peserta", width: 10 },
        { header: "Hadir", width: 8 },
        { header: "Terlambat", width: 11 },
        { header: "Izin", width: 8 },
        { header: "Tidak Hadir", width: 12 },
        { header: "Tinjauan", width: 14 },
        { header: "Belum Difinalisasi", width: 21 },
        { header: "Persentase", width: 12 },
      ],
      rows: report.meetingStats.map((row) => [
        row.meetingTitle,
        wibDateTime(row.meetingStartsAt),
        row.participants,
        row.present,
        row.late,
        row.excused,
        row.absent,
        row.pendingReview,
        row.unfinalized,
        row.attendanceRate / 100,
      ]),
      freezeHeader: true,
      autoFilter: true,
      dateColumns: [1],
      percentColumns: [9],
    };

    const workbook = buildXlsx([memberSheet, detailSheet, statsSheet]);
    const stamp = wibDate(report.generatedAt);
    return new NextResponse(new Uint8Array(workbook), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="flexbox-rekap-kehadiran-${stamp}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
