"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { attendanceStatusLabel, checkinMethodLabel, formatTimeWib } from "@/lib/format";
import type { Meeting } from "@/lib/types";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";

export function SessionRoster({ meeting, closed }: { meeting: Meeting; closed: boolean }) {
  const { state } = useFlexMeet();
  const [query, setQuery] = useState("");
  const [missing, setMissing] = useState(false);
  const participants = useMemo(() => {
    const users = new Map(state.users.map((u) => [u.id, u]));
    const records = new Map(
      state.attendanceRecords.filter((r) => r.meetingId === meeting.id).map((r) => [r.userId, r]),
    );
    return meeting.participantIds
      .map((id) => ({ id, user: users.get(id), record: records.get(id) }))
      .sort((a, b) => (b.record?.checkedInAt ?? "").localeCompare(a.record?.checkedInAt ?? ""));
  }, [state.users, state.attendanceRecords, meeting]);
  const rows = participants.filter(({ user, record }) => {
    if (missing && record && ["present", "late", "excused"].includes(record.status)) return false;
    return [user?.name, user?.memberCode].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  });
  return (
    <section className="min-w-0">
      <h3 className="text-base font-bold">
        Daftar kehadiran <span className="text-fb-ink-secondary">({rows.length})</span>
      </h3>
      <div className="my-2 flex flex-wrap items-center gap-x-4">
        <label className="relative min-w-0 flex-[1_1_170px]">
          <Search size={16} className="absolute left-3 top-3.5 text-fb-ink-secondary" />
          <input
            type="search"
            aria-label="Cari peserta sesi"
            placeholder="Nama atau kode"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 w-full rounded-lg border border-fb-border pl-9 pr-2 text-sm"
          />
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[13px] font-medium">
          <input
            type="checkbox"
            className="size-4 accent-fb-blue"
            checked={missing}
            onChange={(e) => setMissing(e.target.checked)}
          />
          {closed ? "Tanpa check-in atau izin" : "Belum check-in"}
        </label>
      </div>
      <ul
        aria-label="Peserta sesi"
        tabIndex={0}
        className="max-h-80 divide-y divide-fb-border overflow-y-auto pr-1 text-sm"
      >
        {rows.map(({ id, user, record }) => (
          <li key={id} className="flex items-center justify-between gap-2 py-3">
            <div className="min-w-0">
              <p className="font-semibold">{user?.name ?? "Nama tidak tersedia"}</p>
              <p className="text-xs text-fb-ink-secondary">
                {user?.memberCode}
                {record?.checkedInAt &&
                  ` · ${formatTimeWib(record.checkedInAt)} · ${checkinMethodLabel(record.checkinMethod)}`}
              </p>
            </div>
            {record ? (
              <StatusBadge minWidth={false} tone={attendanceBadgeTone(record.status)}>
                {attendanceStatusLabel(record.status, "admin")}
              </StatusBadge>
            ) : (
              <span className="text-right text-xs text-fb-ink-secondary">
                {closed ? "Belum final" : "Belum check-in"}
              </span>
            )}
          </li>
        ))}
      </ul>
      {!rows.length && (
        <p className="py-5 text-sm text-fb-ink-secondary" role="status">
          {query
            ? "Peserta tidak ditemukan."
            : missing
              ? "Semua peserta sudah check-in atau izin."
              : "Belum ada peserta."}
        </p>
      )}
    </section>
  );
}
