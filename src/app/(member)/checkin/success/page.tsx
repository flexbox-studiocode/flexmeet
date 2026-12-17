"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Card } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { attendanceStatusLabel, checkinMethodLabel, formatSubmittedAt } from "@/lib/format";

function Receipt() {
  const { state, currentUser, memberStreak } = useFlexMeet();
  const recordId = useSearchParams().get("recordId");
  // Resolve against the signed-in user's snapshot, including after a reload.
  const record = state.attendanceRecords.find((item) =>
    item.id === recordId && item.userId === currentUser?.id &&
    (item.status === "present" || item.status === "late") &&
    (item.checkinMethod === "qr" || item.checkinMethod === "token")
  );
  const meeting = state.meetings.find((item) => item.id === record?.meetingId);

  return (
    <>
      <MemberHeader title="Bukti kehadiran" backHref="/dashboard" />
      <main className="px-5 pt-6">
        <div className="mx-auto max-w-lg">
          <Card className="p-6 text-center">
            {record && meeting ? (
              <>
                <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-teal-50 text-teal-800">
                  <Check size={32} strokeWidth={2.5} aria-hidden />
                </span>
                <h1 className="mt-5 text-2xl font-bold">Check-in berhasil</h1>
                <p className="mt-1 break-words text-fb-ink-secondary">{meeting.title}</p>
                <dl className="mt-6 space-y-4 border-t border-fb-border pt-5 text-sm">
                  {[
                    ["Status", attendanceStatusLabel(record.status, "member")],
                    ["Waktu", record.checkedInAt ? formatSubmittedAt(record.checkedInAt) : "—"],
                    ["Metode", checkinMethodLabel(record.checkinMethod)],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-2">
                      <dt className="text-fb-ink-secondary">{label}</dt>
                      <dd className="text-right font-bold">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-6 rounded-xl bg-fb-blue-soft px-3 py-3.5 text-sm font-semibold text-fb-blue">
                  Streak saat ini · {memberStreak?.currentStreak ?? 0} pertemuan
                </p>
              </>
            ) : (
              <>
                <h1 className="text-xl font-bold">Bukti kehadiran tidak ditemukan</h1>
                <p className="mt-2 text-sm text-fb-ink-secondary">Periksa status terbarumu di rekap absensi.</p>
              </>
            )}
          </Card>
          <Link href="/attendance" className="mt-5 flex min-h-12 items-center justify-center rounded-xl bg-fb-navy text-sm font-bold text-white">
            Lihat rekap absensi
          </Link>
          <Link href="/dashboard" className="mt-2 flex min-h-12 items-center justify-center text-sm font-bold text-fb-blue">
            Kembali ke beranda
          </Link>
        </div>
      </main>
    </>
  );
}

export default function CheckinSuccessPage() {
  return <Suspense fallback={<p role="status">Memuat kehadiran…</p>}><Receipt /></Suspense>;
}
