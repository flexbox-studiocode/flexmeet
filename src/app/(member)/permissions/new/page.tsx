"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, X } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from "@/components/ui/FormControls";
import { leaveRequestSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { formatShortDateYear } from "@/lib/format";
import type { z } from "zod";

type LeaveFormValues = z.infer<typeof leaveRequestSchema>;

type SubmittedSummary = {
  id: string;
  type: "meeting" | "period";
  label: string;
};

export default function NewPermissionPage() {
  const router = useRouter();
  const { state, currentUser, submitLeaveRequest } = useFlexMeet();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const member = currentUser?.role === "member" ? currentUser : null;

  const eligibleMeetings = useMemo(() => {
    if (!member) return [];
    return state.meetings
      .filter(
        (m) =>
          (m.status === "scheduled" || m.status === "ongoing") &&
          m.participantIds.includes(member.id)
      )
      .sort(
        (a, b) =>
          new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
      );
  }, [state.meetings, member]);

  const defaultMeetingId = useMemo(() => {
    if (!member) return "";
    const attended = new Set(
      state.attendanceRecords
        .filter(
          (r) =>
            r.userId === member.id &&
            (r.status === "present" || r.status === "late")
        )
        .map((r) => r.meetingId)
    );
    return (
      eligibleMeetings.find((m) => !attended.has(m.id))?.id ??
      eligibleMeetings[0]?.id ??
      ""
    );
  }, [eligibleMeetings, member, state.attendanceRecords]);

  const [evidenceName, setEvidenceName] = useState<string | null>(null);
  const [evidencePreviewUrl, setEvidencePreviewUrl] = useState<string | null>(
    null
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPeriod, setIsPeriod] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedSummary | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LeaveFormValues>({
    resolver: zodResolver(leaveRequestSchema),
    defaultValues: {
      requestType: "meeting",
      meetingId: defaultMeetingId,
      startDate: "",
      endDate: "",
      reason: "",
      description: "",
    },
  });

  useEffect(() => {
    if (defaultMeetingId && !getValues("meetingId")) {
      setValue("meetingId", defaultMeetingId);
    }
  }, [defaultMeetingId, getValues, setValue]);

  if (!member) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setFileError("Format foto harus JPEG, PNG, atau WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileError("Ukuran foto maksimal 5 MB.");
      return;
    }

    setEvidenceName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setEvidencePreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = async (values: LeaveFormValues) => {
    setServerError(null);
    const meeting = eligibleMeetings.find((m) => m.id === values.meetingId);
    try {
      const created = await submitLeaveRequest({
        requestType: isPeriod ? "period" : "meeting",
        meetingId: isPeriod ? undefined : values.meetingId,
        startDate: isPeriod ? (values.startDate || undefined) : undefined,
        endDate: isPeriod ? (values.endDate || undefined) : undefined,
        reason: values.reason,
        description: values.description,
        evidenceName,
        evidencePreviewUrl,
      });
      // The success popup is only shown after the API call actually succeeds.
      setSubmitted({
        id: created.id,
        type: isPeriod ? "period" : "meeting",
        label: isPeriod
          ? values.endDate && values.endDate !== values.startDate
            ? `${values.startDate} – ${values.endDate}`
            : values.startDate || "—"
          : `${meeting?.title ?? "Pertemuan"} · ${
              meeting ? formatShortDateYear(meeting.startsAt) : "—"
            }`,
      });
    } catch (err) {
      // Keep every form value intact so the member can fix and retry.
      setServerError(
        err instanceof Error ? err.message : "Gagal mengirim pengajuan izin."
      );
    }
  };

  return (
    <div>
      <MemberHeader title="Ajukan izin" backHref="/permissions" />

      <main className="px-5 pt-6">
        <h1 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-fb-ink lg:text-[28px]">
          Buat pengajuan
        </h1>
        <p className="mt-1.5 text-[14px] text-fb-ink-secondary">
          Admin akan meninjau alasan dan bukti kamu.
        </p>

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-800"
          >
            {serverError}
          </div>
        )}

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="mt-6 lg:grid lg:grid-cols-3 lg:items-start lg:gap-8"
        >
          {/* Main fields */}
          <div className="space-y-5 lg:col-span-2">
            <FormField label="Tipe pengajuan" htmlFor="leave-type-meeting">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipe pengajuan">
                <label
                  className={`flex cursor-pointer items-center rounded-[8px] border px-3.5 py-2.5 text-[13px] font-bold transition-colors ${
                    !isPeriod
                      ? "border-fb-navy bg-fb-navy text-white"
                      : "border-fb-border bg-white text-fb-ink hover:bg-slate-50"
                  }`}
                >
                  <input
                    id="leave-type-meeting"
                    type="radio"
                    name="leave-type"
                    value="meeting"
                    checked={!isPeriod}
                    onChange={() => {
                      setIsPeriod(false);
                      setValue("requestType", "meeting");
                    }}
                    className="mr-2"
                  />
                  Izin pertemuan
                </label>
                <label
                  className={`flex cursor-pointer items-center rounded-[8px] border px-3.5 py-2.5 text-[13px] font-bold transition-colors ${
                    isPeriod
                      ? "border-fb-navy bg-fb-navy text-white"
                      : "border-fb-border bg-white text-fb-ink hover:bg-slate-50"
                  }`}
                >
                  <input
                    id="leave-type-period"
                    type="radio"
                    name="leave-type"
                    value="period"
                    checked={isPeriod}
                    onChange={() => {
                      setIsPeriod(true);
                      setValue("requestType", "period");
                    }}
                    className="mr-2"
                  />
                  Izin periode (rentang tanggal)
                </label>
              </div>
            </FormField>

            {isPeriod ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  label="Tanggal mulai"
                  htmlFor="leave-start-date"
                  error={errors.startDate?.message}
                >
                  <TextInput
                    id="leave-start-date"
                    type="date"
                    {...register("startDate")}
                  />
                </FormField>
                <FormField
                  label="Tanggal selesai"
                  htmlFor="leave-end-date"
                  error={errors.endDate?.message}
                >
                  <TextInput
                    id="leave-end-date"
                    type="date"
                    {...register("endDate")}
                  />
                </FormField>
              </div>
            ) : (
              <FormField
                label="Pertemuan"
                htmlFor="leave-meeting"
                error={errors.meetingId?.message}
              >
                <SelectInput id="leave-meeting" {...register("meetingId")}>
                  {eligibleMeetings.length === 0 ? (
                    <option value="">Belum ada pertemuan yang dapat diajukan</option>
                  ) : (
                    eligibleMeetings.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} · {formatShortDateYear(m.startsAt)}
                      </option>
                    ))
                  )}
                </SelectInput>
              </FormField>
            )}

            <FormField
              label="Alasan wajib"
              htmlFor="leave-reason"
              error={errors.reason?.message}
            >
              <TextInput
                id="leave-reason"
                placeholder="Contoh: Agenda keluarga"
                {...register("reason")}
              />
            </FormField>

            <FormField
              label="Keterangan tambahan (opsional)"
              htmlFor="leave-description"
              error={errors.description?.message}
            >
              <TextArea
                id="leave-description"
                placeholder="Contoh: Ada acara keluarga di luar kota."
                {...register("description")}
              />
            </FormField>
          </div>

          {/* Evidence + submit sidebar */}
          <div className="mt-5 space-y-2 lg:col-span-1 lg:mt-0 lg:rounded-[10px] lg:border lg:border-fb-border lg:bg-white lg:p-5">
            <span className="block text-[13px] font-bold text-fb-ink">
              Foto bukti (opsional)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />

            {evidenceName ? (
              <div className="overflow-hidden rounded-xl border border-fb-border bg-white">
                {evidencePreviewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={evidencePreviewUrl}
                    alt={`Pratinjau ${evidenceName}`}
                    className="max-h-[180px] w-full bg-fb-slate-soft object-contain"
                  />
                )}
                <div className="flex items-center justify-between gap-2 border-t border-fb-border px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-fb-ink">
                      {evidenceName}
                    </p>
                    <p className="text-[11.5px] text-fb-ink-secondary">
                      Lampiran siap dikirim secara privat
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEvidenceName(null);
                      setEvidencePreviewUrl(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    aria-label="Hapus foto bukti"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-fb-slate-soft text-fb-ink hover:bg-slate-200 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-fb-border bg-white px-4 text-[14px] font-bold text-fb-ink transition-colors hover:bg-slate-50 cursor-pointer"
              >
                <Upload
                  className="absolute left-4 h-[15px] w-[15px] text-fb-ink"
                  strokeWidth={2}
                />
                <span>Pilih foto</span>
              </button>
            )}

            {fileError && (
              <p role="alert" className="text-[12px] font-medium text-[#9f2d2d]">
                {fileError}
              </p>
            )}
            <p className="text-[12px] text-fb-ink-secondary">
              Foto hanya dapat diakses oleh kamu dan admin.
            </p>

            <div className="pt-3">
              <Button
                type="submit"
                fullWidth
                disabled={isSubmitting || (!isPeriod && eligibleMeetings.length === 0)}
              >
                {isSubmitting ? "Mengirim..." : "Kirim pengajuan"}
              </Button>
            </div>
          </div>
        </form>

        {submitted && (
          <Modal
            open
            onClose={() => {
              setSubmitted(null);
              router.push("/permissions");
            }}
            title="Pengajuan berhasil dikirim"
            description="Pengajuan izin kamu sudah diterima dan menunggu peninjauan Admin."
          >
            <div className="space-y-4">
              <div className="rounded-[10px] border border-fb-border bg-slate-50 px-4 py-3.5">
                <p className="text-[12px] font-bold uppercase tracking-[0.04em] text-fb-ink-secondary">
                  Tipe
                </p>
                <p className="mt-0.5 text-[14px] font-bold text-fb-ink">
                  {submitted.type === "period" ? "Izin periode" : "Izin pertemuan"}
                </p>
                <p className="mt-1 text-[13px] text-fb-ink-secondary">{submitted.label}</p>
                <div className="mt-2.5">
                  <StatusBadge tone="mid">Menunggu</StatusBadge>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Button
                  fullWidth
                  onClick={() => router.push(`/permissions/${submitted.id}`)}
                >
                  Lihat pengajuan
                </Button>
                <Button
                  fullWidth
                  variant="secondary"
                  onClick={() => router.push("/permissions")}
                >
                  Kembali ke halaman Izin
                </Button>
              </div>
            </div>
          </Modal>
        )}
      </main>
    </div>
  );
}
