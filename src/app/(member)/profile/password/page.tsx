"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput } from "@/components/ui/FormControls";
import { changePasswordSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import type { z } from "zod";

type PasswordFormValues = z.infer<typeof changePasswordSchema>;

export default function MemberChangePasswordPage() {
  const router = useRouter();
  const { changePassword, showToast } = useFlexMeet();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  const onSubmit = async (values: PasswordFormValues) => {
    await changePassword(values.currentPassword, values.newPassword);
    showToast("Kata sandi berhasil diperbarui");
    router.push("/profile");
  };

  return (
    <div>
      <MemberHeader title="Ubah kata sandi" backHref="/profile" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Ubah kata sandi
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Masukkan kata sandi saat ini dan yang baru.
        </p>

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="mt-6 space-y-5"
        >
          <FormField
            label="Kata sandi saat ini"
            htmlFor="current-password"
            error={errors.currentPassword?.message}
          >
            <TextInput
              id="current-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••"
              {...register("currentPassword")}
            />
          </FormField>

          <FormField
            label="Kata sandi baru"
            htmlFor="new-password"
            error={errors.newPassword?.message}
          >
            <TextInput
              id="new-password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••••••"
              {...register("newPassword")}
            />
          </FormField>

          <FormField
            label="Ulangi kata sandi baru"
            htmlFor="confirm-new-password"
            error={errors.confirmNewPassword?.message}
          >
            <TextInput
              id="confirm-new-password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••••••"
              {...register("confirmNewPassword")}
            />
          </FormField>

          <div className="pt-3">
            <Button type="submit" fullWidth disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan..." : "Simpan kata sandi"}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}
