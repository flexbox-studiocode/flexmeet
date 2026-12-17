"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/Button";
import { FormField, PasswordInput, TextInput } from "@/components/ui/FormControls";
import { loginSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { resolvePostLoginDestination } from "@/lib/auth-routing";
import type { z } from "zod";

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const { login, hydrated, currentUser, showToast } = useFlexMeet();
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated && currentUser) {
      router.replace(resolvePostLoginDestination(currentUser.role, nextParam));
    }
  }, [hydrated, currentUser, nextParam, router]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const session = await login(values.email, values.password);
      showToast(`Selamat datang, ${session.user.name}`);
      router.replace(resolvePostLoginDestination(session.user.role, nextParam));
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Gagal masuk ke akun."
      );
    }
  };

  return (
    <AuthLayout>
      <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink lg:text-[34px]">
              Masuk ke akun
            </h1>
            <p className="mt-1.5 text-[13px] text-fb-ink-secondary">
              Gunakan email akun FlexBox kamu.
            </p>

            {serverError && (
              <div
                role="alert"
                aria-live="polite"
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
                htmlFor="login-email"
                error={errors.email?.message}
              >
                <TextInput
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@flexboxstudio.site"
                  {...register("email")}
                />
              </FormField>

              <FormField
                label="Kata sandi"
                htmlFor="login-password"
                error={errors.password?.message}
              >
                <PasswordInput
                  id="login-password"
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  {...register("password")}
                />
              </FormField>

              <div className="pt-2">
                <Button
                  type="submit"
                  fullWidth
                  disabled={!hydrated || isSubmitting}
                >
                  {isSubmitting ? "Memproses..." : "Masuk"}
                </Button>
              </div>
            </form>

            <p className="mt-5 text-[12px] text-fb-ink-secondary">
              Belum punya akses? Hubungi admin FlexBox.
            </p>
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-fb-bg">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
