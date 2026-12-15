"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/Button";
import { FormField, PasswordInput, TextInput } from "@/components/ui/FormControls";
import { activateSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import type { z } from "zod";

type ActivateFormValues = z.infer<typeof activateSchema>;

function ActivateFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") || "";
  const tokenParam = searchParams.get("token") || undefined;
  const { activateAccount, hydrated, showToast } = useFlexMeet();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ActivateFormValues>({
    resolver: zodResolver(activateSchema),
    defaultValues: {
      email: emailParam,
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (values: ActivateFormValues) => {
    setServerError(null);
    try {
      const session = await activateAccount(
        values.email,
        values.password,
        tokenParam
      );
      showToast("Akun berhasil diaktifkan", `Selamat datang, ${session.user.name}`);
      router.push("/dashboard");
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Gagal mengaktifkan akun."
      );
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#e9effa]/60">
      <div className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col bg-[#f3f6fc] md:border-x md:border-[#d8e2f2] md:shadow-sm">
        <div className="flex h-[169px] flex-col justify-between bg-[#deebff] px-6 pb-6 pt-8">
          <BrandLogo size="lg" />
          <p className="text-[10px] font-bold tracking-[0.04em] text-[#2052a0]">
            ABSENSI INTERNAL FLEXBOX
          </p>
        </div>

        <main className="flex-1 px-6 pb-10 pt-10">
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Aktifkan akun
          </h1>
          <p className="mt-1.5 text-[13px] text-[#4a5d7a]">
            Buat kata sandi untuk akun yang disiapkan admin.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-5 rounded-[8px] border border-[#d8e2f2] bg-[#eaf0f9] px-4 py-3 text-[13px] text-[#162644]"
            >
              {serverError}
            </div>
          )}

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-8 space-y-5"
          >
            <FormField
              label="Email"
              htmlFor="activate-email"
              error={errors.email?.message}
            >
              <TextInput
                id="activate-email"
                type="email"
                {...register("email")}
              />
            </FormField>

            <FormField
              label="Kata sandi baru"
              htmlFor="activate-password"
              error={errors.password?.message}
            >
              <PasswordInput
                id="activate-password"
                autoComplete="new-password"
                placeholder="••••••••••"
                {...register("password")}
              />
            </FormField>

            <FormField
              label="Konfirmasi kata sandi"
              htmlFor="activate-confirm"
              error={errors.confirmPassword?.message}
            >
              <PasswordInput
                id="activate-confirm"
                autoComplete="new-password"
                placeholder="••••••••••"
                {...register("confirmPassword")}
              />
            </FormField>

            <div className="pt-2">
              <Button
                type="submit"
                fullWidth
                disabled={!hydrated || isSubmitting}
              >
                {isSubmitting ? "Mengaktifkan..." : "Aktifkan akun"}
              </Button>
            </div>
          </form>

          <p className="mt-5 text-[12px] text-[#4a5d7a]">
            Tautan aktivasi hanya berlaku satu kali.
          </p>
        </main>
      </div>
    </div>
  );
}

export default function ActivatePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f3f6fc]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
        </div>
      }
    >
      <ActivateFormContent />
    </Suspense>
  );
}
