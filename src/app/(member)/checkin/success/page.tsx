"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { attendanceStatusLabel, checkinMethodLabel, formatSubmittedAt } from "@/lib/format";

function Receipt() {
  const { state, currentUser, memberStreak } = useFlexMeet();
  const recordId = useSearchParams().get("recordId");
  // Resolve against the signed-in user's snapshot, including after a reload.
  const record = state.attendanceRecords.find(
    (item) =>
      item.id === recordId &&
      item.userId === currentUser?.id &&
      (item.status === "present" || item.status === "late") &&
      (item.checkinMethod === "qr" || item.checkinMethod === "token"),
  );
  const meeting = state.meetings.find((item) => item.id === record?.meetingId);

  return (
    <>
      <MemberHeader title="Bukti kehadiran" backHref="/dashboard" />
      <main className="px-5 pt-6">
        <div className="mx-auto max-w-md">
          <section className="rounded-2xl border border-fb-border bg-white p-5 text-center sm:p-7">
            {record && meeting ? (
              <>
                <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-700 text-white">
                  <Check size={32} strokeWidth={2.5} aria-hidden />
                </span>
                <h1 className="mt-4 text-2xl font-bold">Check-in berhasil</h1>
                <p className="mt-2 break-words font-medium text-fb-ink-secondary">{meeting.title}</p>
                <dl className="mt-6 space-y-3 border-t border-dashed border-fb-border-strong pt-5 text-sm">
                  {[
                    ["Anggota", currentUser?.name],
                    ["Status", attendanceStatusLabel(record.status, "member")],
                    ["Waktu", record.checkedInAt ? formatSubmittedAt(record.checkedInAt) : "—"],
                    ["Metode", checkinMethodLabel(record.checkinMethod)],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-2">
                      <dt className="text-fb-ink-secondary">{label}</dt>
                      <dd className="text-right font-bold">
                        {label === "Status" ? (
                          <StatusBadge tone={attendanceBadgeTone(record.status)}>{value}</StatusBadge>
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-5 border-t border-dashed border-fb-border-strong pt-4 text-sm text-fb-ink-secondary">
                  Streak saat ini · {memberStreak?.currentStreak ?? 0} pertemuan
                </p>
              </>
            ) : (
              <>
                <h1 className="text-xl font-bold">Bukti kehadiran tidak ditemukan</h1>
                <p className="mt-2 text-sm text-fb-ink-secondary">
                  Periksa status terbarumu di rekap absensi.
                </p>
              </>
            )}
          </section>
          <Link href="/attendance" className="action mt-5 w-full">
            Lihat rekap absensi
          </Link>
          <Link
            href="/dashboard"
            className="mt-2 flex min-h-12 items-center justify-center text-sm font-bold text-fb-blue"
          >
            Kembali ke beranda
          </Link>
        </div>
      </main>
    </>
  );
}

export default function CheckinSuccessPage() {
  return (
    <Suspense fallback={<p role="status">Memuat kehadiran…</p>}>
      <Receipt />
    </Suspense>
  );
}
