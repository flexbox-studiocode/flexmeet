import "server-only";
import { NextResponse } from "next/server";
import { requireAdmin, errorResponse, parseWith } from "@/server/http";
import { buildAttendanceReport, reportQuery } from "@/server/attendance-report";

export async function GET(request: Request): Promise<Response> {
  try {
    await requireAdmin(request);
    const { searchParams } = new URL(request.url);
    const query = parseWith(reportQuery, Object.fromEntries(searchParams.entries()));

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

    // `buildAttendanceReport` already applies the status filter to both the
    // member recap and the meeting detail rows, so the two views always share
    // the same dataset as the summary and the Excel export.
    const detail = query.mode === "members" ? report.members : report.attendance;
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
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
