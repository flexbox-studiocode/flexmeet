import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, errorResponse } from "@/server/http";
import { buildAttendanceReport } from "@/server/attendance-report";

const querySchema = z.object({
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  memberId: z.string().optional(),
  meetingId: z.string().optional(),
  status: z
    .enum(["present", "late", "excused", "absent", "pending_review", "all"])
    .optional(),
  accountStatus: z
    .enum(["active", "invited", "suspended", "archived", "all"])
    .optional(),
  q: z.string().optional(),
  mode: z.enum(["members", "meetings"]).default("members"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});

export async function GET(request: Request): Promise<Response> {
  try {
    await requireAdmin(request);
    const { searchParams } = new URL(request.url);
    const query = querySchema.parse(Object.fromEntries(searchParams.entries()));

    const status =
      query.status && query.status !== "all" ? query.status : undefined;
    const accountStatus =
      query.accountStatus && query.accountStatus !== "all"
        ? query.accountStatus
        : undefined;

    const report = await buildAttendanceReport({
      start: query.start,
      end: query.end,
      memberId: query.memberId,
      meetingId: query.meetingId,
      status,
      accountStatus,
      q: query.q,
    });

    const membersFiltered = report.members.filter((row) => {
      if (!query.status || query.status === "all") return true;
      if (query.status === "excused") return row.excused > 0;
      if (query.status === "present") return row.present > 0;
      if (query.status === "late") return row.late > 0;
      if (query.status === "absent") return row.absent > 0;
      if (query.status === "pending_review") return row.pendingReview > 0;
      return true;
    });

    const attendanceFiltered = report.attendance.filter((row) => {
      if (!query.status || query.status === "all") return true;
      return row.status === query.status;
    });

    const detail = query.mode === "members" ? membersFiltered : attendanceFiltered;
    const total = detail.length;
    const start = (query.page - 1) * query.pageSize;
    const pageRows = detail.slice(start, start + query.pageSize);

    return NextResponse.json({
      filters: report.filters,
      generatedAt: report.generatedAt,
      summary: report.summary,
      mode: query.mode,
      page: query.page,
      pageSize: query.pageSize,
      total,
      rows: pageRows,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
