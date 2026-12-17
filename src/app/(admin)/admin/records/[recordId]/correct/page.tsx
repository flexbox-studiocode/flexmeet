"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  FormField,
  SelectInput,
  TextArea,
} from "@/components/ui/FormControls";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { correctionSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatShortDateYear,
  formatTimeWib,
} from "@/lib/format";
import type { z } from "zod";

type CorrectionValues = z.infer<typeof correctionSchema>;

export default function AdminCorrectAttendancePage() {
  const params = useParams<{ recordId: string }>();
  const router = useRouter();
  const { state, correctAttendance, showToast } = useFlexMeet();
  const [serverError, setServerError] = useState<string | null>(null);

  const record = state.attendanceRecords.find((r) => r.id === params.recordId);

  const meeting = record
    ? state.meetings.find((m) => m.id === record.meetingId)
    : undefined;
  const user = record
    ? state.users.find((u) => u.id === record.userId)
    : undefined;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CorrectionValues>({
    resolver: zodResolver(correctionSchema),
    defaultValues: {
      status: record?.status === "present" ? "late" : "present",
      reason: "",
    },
  });

  if (!record || !meeting || !user) {
    return (
      <Card className="space-y-4 p-6 text-center text-[14px] text-fb-ink-secondary">
        <p>Catatan kehadiran tidak ditemukan.</p>
        <div>
          <Link
            href="/admin/records"
            className="inline-flex h-[40px] items-center justify-center rounded-[8px] border border-fb-border px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-bg"
          >
            Kembali ke rekap
          </Link>
        </div>
      </Card>
    );
  }

  const onSubmit = async (values: CorrectionValues) => {
    setServerError(null);
    try {
      await correctAttendance({
        recordId: record.id,
        status: values.status,
        reason: values.reason,
      });
      showToast(
        "Koreksi kehadiran disimpan",
        `Status ${user.name} diperbarui dan streak dihitung ulang.`
      );
      router.push(`/admin/records/logs?meetingId=${meeting.id}`);
    } catch (err) {
      setServerError(apiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
          Koreksi kehadiran
        </h1>
        <p className="mt-1 text-[14px] text-fb-ink-secondary">
          {meeting.title} · {formatShortDateYear(meeting.startsAt)} ·{" "}
          {user.name}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_310px] lg:items-start">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Ubah status kehadiran
          </h2>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <StatusBadge tone={attendanceBadgeTone(record.status)} minWidth={false} className="px-4">
              {attendanceStatusLabel(record.status, "admin")}
            </StatusBadge>
            <span className="text-[13px] text-fb-ink-secondary">
              Status saat ini ·{" "}
              {record.checkedInAt
                ? `Check-in ${checkinMethodLabel(record.checkinMethod)}, ${formatTimeWib(record.checkedInAt)}`
                : "Tanpa check-in"}
            </span>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-6 space-y-5"
          >
            {serverError && (
              <div
                role="alert"
                className="rounded-[8px] border border-fb-border bg-fb-slate-muted px-4 py-3 text-[13px] text-fb-ink"
              >
                {serverError}
              </div>
            )}
            <FormField
              label="Status baru"
              htmlFor="correct-status"
              error={errors.status?.message}
            >
              <SelectInput id="correct-status" {...register("status")}>
                <option value="present">Hadir</option>
                <option value="late">Terlambat</option>
                <option value="excused">Izin</option>
                <option value="pending_review">Menunggu izin</option>
                <option value="absent">Tidak hadir</option>
              </SelectInput>
            </FormField>

            <FormField
              label="Alasan koreksi wajib"
              htmlFor="correct-reason"
              error={errors.reason?.message}
            >
              <TextArea
                id="correct-reason"
                placeholder="Contoh: Waktu check-in diverifikasi oleh penanggung jawab."
                {...register("reason")}
              />
            </FormField>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link href={`/admin/records?meetingId=${meeting.id}`}>
                <Button variant="secondary" size="sm">
                  Batal
                </Button>
              </Link>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Menyimpan..." : "Simpan koreksi"}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Dampak perubahan
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-fb-ink-secondary">
            Koreksi dicatat bersama nama admin dan waktu perubahan. Streak
            dihitung ulang.
          </p>
        </Card>
      </div>
    </div>
  );
}
