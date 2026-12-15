"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, X } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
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

export default function NewPermissionPage() {
  const router = useRouter();
  const { state, currentUser, submitLeaveRequest, showToast } = useFlexMeet();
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

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LeaveFormValues>({
    resolver: zodResolver(leaveRequestSchema),
    defaultValues: {
      meetingId: defaultMeetingId,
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
    try {
      const created = await submitLeaveRequest({
        meetingId: values.meetingId,
        reason: values.reason,
        description: values.description,
        evidenceName,
        evidencePreviewUrl,
      });
      showToast("Pengajuan izin terkirim");
      router.push(`/permissions/submitted?id=${created.id}`);
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Gagal mengirim pengajuan izin."
      );
    }
  };

  return (
    <div>
      <MemberHeader title="Ajukan izin" backHref="/permissions" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644] lg:text-[26px]">
          Buat pengajuan
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Admin akan meninjau alasan dan bukti kamu.
        </p>

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-[8px] border border-[#d8e2f2] bg-[#eaf0f9] px-4 py-3 text-[13px] text-[#162644]"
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
          <div className="mt-5 space-y-2 lg:col-span-1 lg:mt-0 lg:rounded-[10px] lg:border lg:border-[#d8e2f2] lg:bg-white lg:p-5">
            <span className="block text-[13px] font-bold text-[#162644]">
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
              <div className="flex items-center justify-between rounded-[8px] border border-[#d8e2f2] bg-white px-3.5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold text-[#162644]">
                    {evidenceName}
                  </p>
                  <p className="text-[11.5px] text-[#4a5d7a]">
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
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#e8eff9] text-[#162644] hover:bg-[#dce7f7] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff] cursor-pointer"
              >
                <Upload
                  className="absolute left-4 h-[15px] w-[15px] text-[#162644]"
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
            <p className="text-[12px] text-[#4a5d7a]">
              Foto hanya dapat diakses oleh kamu dan admin.
            </p>

            <div className="pt-3">
              <Button
                type="submit"
                fullWidth
                disabled={isSubmitting || eligibleMeetings.length === 0}
              >
                {isSubmitting ? "Mengirim..." : "Kirim pengajuan"}
              </Button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
