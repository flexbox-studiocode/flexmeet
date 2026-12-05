"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput } from "@/components/ui/FormControls";
import { loginSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import type { z } from "zod";

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { login, loginDemoAdmin, showToast } = useFlexMeet();
  const [serverError, setServerError] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);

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
      if (session.user.role === "admin") {
        router.push("/admin/dashboard");
      } else {
        router.push("/dashboard");
      }
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Gagal masuk ke akun."
      );
    }
  };

  const handleDemoAdmin = async () => {
    setDemoLoading(true);
    setServerError(null);
    try {
      await loginDemoAdmin();
      showToast("Masuk sebagai Admin FlexBox", "Raka Wijaya");
      router.push("/admin/dashboard");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#e9effa]/60">
      <div className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col bg-[#f3f6fc] md:border-x md:border-[#d8e2f2] md:shadow-sm">
        {/* Top brand panel matching Figma 1:808 */}
        <div className="flex h-[169px] flex-col justify-between bg-[#deebff] px-6 pb-6 pt-8">
          <BrandLogo size="lg" />
          <p className="text-[10px] font-bold tracking-[0.04em] text-[#2052a0]">
            ABSENSI INTERNAL FLEXBOX
          </p>
        </div>

        {/* Form content */}
        <main className="flex-1 px-6 pb-10 pt-10">
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Masuk ke akun
          </h1>
          <p className="mt-1.5 text-[13px] text-[#4a5d7a]">
            Gunakan email akun FlexBox kamu.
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
              htmlFor="login-email"
              error={errors.email?.message}
            >
              <TextInput
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="nama@example.com"
                {...register("email")}
              />
            </FormField>

            <FormField
              label="Kata sandi"
              htmlFor="login-password"
              error={errors.password?.message}
            >
              <TextInput
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••••"
                {...register("password")}
              />
            </FormField>

            <div className="pt-2">
              <Button
                type="submit"
                fullWidth
                disabled={isSubmitting || demoLoading}
              >
                {isSubmitting ? "Memproses..." : "Masuk"}
              </Button>
            </div>
          </form>

          <p className="mt-5 text-[12px] text-[#4a5d7a]">
            Belum punya akses? Hubungi admin FlexBox.
          </p>

          <div className="mt-8">
            <Button
              variant="secondary"
              fullWidth
              disabled={isSubmitting || demoLoading}
              onClick={handleDemoAdmin}
            >
              {demoLoading ? "Membuka demo admin..." : "Lihat demo admin"}
            </Button>
          </div>
        </main>
      </div>
    </div>
  );
}
