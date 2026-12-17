"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthLayout } from "@/components/layout/AuthLayout";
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
    <AuthLayout>
      <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Aktifkan akun
          </h1>
          <p className="mt-1.5 text-[13px] text-fb-ink-secondary">
            Buat kata sandi untuk akun yang disiapkan admin.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-800"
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

          <p className="mt-5 text-[12px] text-fb-ink-secondary">
            Tautan aktivasi hanya berlaku satu kali. Sudah punya akun aktif?{" "}
            <Link href="/login" className="font-bold text-fb-blue hover:underline">
              Masuk di sini
            </Link>
            .
          </p>
    </AuthLayout>
  );
}

export default function ActivatePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-fb-bg">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <ActivateFormContent />
    </Suspense>
  );
}
