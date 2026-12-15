"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  FormField,
  SelectInput,
  TextInput,
} from "@/components/ui/FormControls";
import { settingsSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import type { z } from "zod";

type SettingsValues = z.infer<typeof settingsSchema>;

export default function AdminSettingsPage() {
  const { state, updateSettings, showToast } = useFlexMeet();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: state.settings,
  });

  useEffect(() => {
    reset(state.settings);
  }, [state.settings, reset]);

  const onSubmit = async (values: SettingsValues) => {
    setServerError(null);
    try {
      await updateSettings(values);
      showToast(
        "Pengaturan disimpan",
        "Nilai awal pertemuan baru telah diperbarui."
      );
    } catch (err) {
      setServerError(apiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Pengaturan
        </h1>
        <p className="mt-1 text-[14px] text-[#4a5d7a]">
          Atur zona waktu dan nilai awal untuk pertemuan baru.
        </p>
      </div>

      {/* 2-Column Layout — Figma 1:3389 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_310px] lg:items-start">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Waktu dan absensi
          </h2>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-5 space-y-5"
          >
            {serverError && (
              <div
                role="alert"
                className="rounded-[8px] border border-[#d8e2f2] bg-[#eaf0f9] px-4 py-3 text-[13px] text-[#162644]"
              >
                {serverError}
              </div>
            )}
            <FormField
              label="Zona waktu"
              htmlFor="settings-timezone"
              error={errors.timezone?.message}
            >
              <SelectInput id="settings-timezone" {...register("timezone")}>
                <option value="Asia/Jakarta (WIB)">Asia/Jakarta (WIB)</option>
                <option value="Asia/Makassar (WITA)">
                  Asia/Makassar (WITA)
                </option>
                <option value="Asia/Jayapura (WIT)">Asia/Jayapura (WIT)</option>
              </SelectInput>
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Buka check-in sebelum mulai (menit)"
                htmlFor="settings-lead"
                error={errors.checkinLeadMinutes?.message}
              >
                <TextInput
                  id="settings-lead"
                  type="number"
                  min={0}
                  max={120}
                  rightIcon={<Clock className="h-4 w-4" />}
                  {...register("checkinLeadMinutes")}
                />
              </FormField>

              <FormField
                label="Tutup check-in setelah mulai (menit)"
                htmlFor="settings-close"
                error={errors.checkinCloseMinutes?.message}
              >
                <TextInput
                  id="settings-close"
                  type="number"
                  min={5}
                  max={180}
                  rightIcon={<Clock className="h-4 w-4" />}
                  {...register("checkinCloseMinutes")}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Ambang terlambat setelah mulai (menit)"
                htmlFor="settings-late"
                error={errors.lateAfterMinutes?.message}
              >
                <TextInput
                  id="settings-late"
                  type="number"
                  min={0}
                  max={120}
                  rightIcon={<Clock className="h-4 w-4" />}
                  {...register("lateAfterMinutes")}
                />
              </FormField>

              <FormField
                label="Panjang token cadangan (digit)"
                htmlFor="settings-token-len"
                error={errors.backupTokenLength?.message}
              >
                <TextInput
                  id="settings-token-len"
                  type="number"
                  min={6}
                  max={12}
                  {...register("backupTokenLength")}
                />
              </FormField>
            </div>

            <div className="flex justify-end pt-3">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Menyimpan..." : "Simpan pengaturan"}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Aturan streak
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-[#4a5d7a]">
            Hadir dan terlambat menambah streak. Izin dan absen memutus streak.
          </p>
          <p className="mt-3 text-[13px] leading-relaxed text-[#4a5d7a]">
            Pertemuan opsional dan dibatalkan dilewati dalam perhitungan.
          </p>
        </Card>
      </div>
    </div>
  );
}
