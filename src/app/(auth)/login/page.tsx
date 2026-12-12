"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/Button";
import { FormField, PasswordInput, TextInput } from "@/components/ui/FormControls";
import { loginSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import type { z } from "zod";

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { login, showToast } = useFlexMeet();
  const [serverError, setServerError] = useState<string | null>(null);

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

  return (
    <div className="min-h-screen w-full bg-[#e9effa]/60 lg:bg-white">
      <div className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col bg-[#f3f6fc] lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(420px,560px)] lg:bg-white">
        {/* Desktop brand panel */}
        <section className="relative hidden overflow-hidden bg-[#deebff] px-12 py-14 lg:flex lg:flex-col lg:justify-between xl:px-16">
          <BrandLogo size="lg" />
          <div className="max-w-[440px]">
            <p className="text-[11px] font-bold tracking-[0.12em] text-[#2052a0]">
              ABSENSI INTERNAL FLEXBOX
            </p>
            <h2 className="mt-4 text-[40px] font-bold leading-[1.1] tracking-[-0.03em] text-[#162644] xl:text-[46px]">
              Satu tempat untuk kehadiran tim FlexBox.
            </h2>
            <p className="mt-5 text-[15px] leading-relaxed text-[#4a5d7a]">
              Check-in lewat QR atau token, pantau streak, dan ajukan izin
              langsung dari akun anggota kamu.
            </p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              {["QR check-in", "Token cadangan", "Rekap kehadiran"].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-[#c3d2ea] bg-white/70 px-3.5 py-1.5 text-[12px] font-bold text-[#2052a0]"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
          <p className="text-[12px] text-[#4a5d7a]">
            FlexBox Studio · Internal attendance
          </p>
        </section>

        {/* Mobile brand panel */}
        <div className="flex h-[169px] flex-col justify-between bg-[#deebff] px-6 pb-6 pt-8 lg:hidden">
          <BrandLogo size="lg" />
          <p className="text-[10px] font-bold tracking-[0.04em] text-[#2052a0]">
            ABSENSI INTERNAL FLEXBOX
          </p>
        </div>

        <main className="flex flex-1 flex-col justify-center px-6 pb-10 pt-10 lg:bg-white lg:px-14 lg:py-14 xl:px-20">
          <div className="mx-auto w-full max-w-[420px]">
            <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644] lg:text-[34px]">
              Masuk ke akun
            </h1>
            <p className="mt-1.5 text-[13px] text-[#4a5d7a]">
              Gunakan email akun FlexBox kamu.
            </p>

            {serverError && (
              <div
                role="alert"
                aria-live="polite"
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
                <Button type="submit" fullWidth disabled={isSubmitting}>
                  {isSubmitting ? "Memproses..." : "Masuk"}
                </Button>
              </div>
            </form>

            <p className="mt-5 text-[12px] text-[#4a5d7a]">
              Belum punya akses? Hubungi admin FlexBox.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}