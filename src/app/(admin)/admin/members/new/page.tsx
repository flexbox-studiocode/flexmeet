"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormField, PasswordInput, TextInput } from "@/components/ui/FormControls";
import { createMemberSchema, emptyToUndefined } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { accountStatusLabel } from "@/lib/format";
import { StatusBadge, accountBadgeTone } from "@/components/ui/StatusBadge";
import type { UserAccount } from "@/lib/types";
import type { z } from "zod";

type CreateMemberValues = z.infer<typeof createMemberSchema>;
type CreatedMemberResult = UserAccount & { activationUrl?: string };

export default function AdminCreateMemberPage() {
  const { createMember, showToast } = useFlexMeet();
  const [createdMember, setCreatedMember] = useState<CreatedMemberResult | null>(
    null
  );
  const [serverError, setServerError] = useState<string | null>(null);
  const [provisionMode, setProvisionMode] = useState<"invite" | "direct">("invite");

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateMemberValues>({
    resolver: zodResolver(createMemberSchema),
    defaultValues: {
      name: "",
      email: "",
      // Kode anggota opsional: nilai kosong dibiarkan undefined agar tidak
      // ditolak skema, sesuai `setValueAs` pada field di bawah.
      memberCode: undefined,
      provisionMode: "invite",
    },
  });

  const pilihMode = (mode: "invite" | "direct") => {
    setProvisionMode(mode);
    setValue("provisionMode", mode, { shouldValidate: false });
  };

  const onSubmit = async (values: CreateMemberValues) => {
    setServerError(null);
    try {
      const created = (await createMember({
        name: values.name,
        email: values.email,
        memberCode: values.memberCode || undefined,
        password: provisionMode === "direct" ? values.password || undefined : undefined,
        provisionMode,
      })) as CreatedMemberResult;
      const activationUrl =
        provisionMode === "invite"
          ? created.activationUrl || `/activate?email=${encodeURIComponent(created.email)}`
          : undefined;
      setCreatedMember({ ...created, activationUrl });
      if (provisionMode === "direct") {
        showToast("Akun anggota dibuat", `Akun ${created.name} langsung aktif. Silakan login.`);
      } else {
        showToast("Akun anggota dibuat", `Tautan aktivasi dikirim ke ${created.email}`);
      }
    } catch (err) {
      setServerError(apiErrorMessage(err));
    }
  };

  // Figma 1:2580 — Aktivasi dikirim / Akun anggota aktif
  if (createdMember) {
    const isDirectCreated = createdMember.accountStatus === "active";
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            {isDirectCreated ? "Akun anggota aktif" : "Aktivasi dikirim"}
          </h1>
          <p className="mt-1 text-[14px] text-fb-ink-secondary">
            Akun anggota berhasil dibuat.
          </p>
        </div>

        <Card className="max-w-[540px] p-6">
          <StatusBadge tone={accountBadgeTone(createdMember.accountStatus)}>
            {accountStatusLabel(createdMember.accountStatus)}
          </StatusBadge>
          <h2 className="mt-4 text-[22px] font-bold text-fb-ink">
            Selamat datang {createdMember.name}
          </h2>
          <p className="mt-2 text-[13.5px] text-fb-ink-secondary">
            {isDirectCreated
              ? "Akun anggota sudah aktif. Bisa login langsung."
              : "Tautan aktivasi berlaku 7 hari dan hanya bisa dipakai satu kali."}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/admin/members">
              <Button size="sm">Kembali ke daftar anggota</Button>
            </Link>
            {!isDirectCreated && createdMember.activationUrl && (
              <Link href={createdMember.activationUrl}>
                <Button variant="secondary" size="sm">
                  Buka tautan aktivasi
                </Button>
              </Link>
            )}
          </div>
        </Card>
      </div>
    );
  }

  // Figma 1:2400 — Buat akun anggota
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
          Buat akun anggota
        </h1>
        <p className="mt-1 text-[14px] text-fb-ink-secondary">
          Siapkan akun yang kemudian diaktifkan oleh anggota.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_310px] lg:items-start">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">Data anggota</h2>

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
            className="mt-5 space-y-5"
          >
            <FormField
              label="Nama lengkap"
              htmlFor="member-name"
              error={errors.name?.message}
            >
              <TextInput
                id="member-name"
                placeholder="Salsa Rahma"
                {...register("name")}
              />
            </FormField>

            <FormField
              label="Email"
              htmlFor="member-email"
              error={errors.email?.message}
            >
              <TextInput
                id="member-email"
                type="email"
                placeholder="salsa@example.com"
                {...register("email")}
              />
            </FormField>

            <FormField
              label="Kode anggota"
              htmlFor="member-code"
              error={errors.memberCode?.message}
            >
              <TextInput
                id="member-code"
                placeholder="FB-025"
                {...register("memberCode", { setValueAs: emptyToUndefined })}
              />
              <p className="text-[11.5px] text-fb-ink-secondary">Opsional</p>
            </FormField>

            <fieldset className="pt-3">
              <legend className="mb-2 text-[13px] font-semibold text-fb-ink">
                Cara membuat akun
              </legend>
              <div className="flex flex-col gap-2">
                <label className="flex cursor-pointer items-center gap-2 text-[13.5px] text-fb-ink">
                  <input
                    type="radio"
                    name="provision-mode"
                    value="invite"
                    checked={provisionMode === "invite"}
                    onChange={() => pilihMode("invite")}
                    className="h-4 w-4 accent-fb-navy"
                  />
                  Undang via tautan
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[13.5px] text-fb-ink">
                  <input
                    type="radio"
                    name="provision-mode"
                    value="direct"
                    checked={provisionMode === "direct"}
                    onChange={() => pilihMode("direct")}
                    className="h-4 w-4 accent-fb-navy"
                  />
                  Aktifkan langsung
                </label>
              </div>
            </fieldset>

            {provisionMode === "direct" && (
              <FormField
                label="Kata sandi awal"
                htmlFor="member-password"
                error={errors.password?.message}
              >
                <PasswordInput
                  id="member-password"
                  placeholder="Rahasia123"
                  {...register("password", {
                    setValueAs: (val: string) => (val ? val : undefined),
                  })}
                />
                <p className="text-[11.5px] text-fb-ink-secondary">
                  Minimal 8 karakter.
                </p>
              </FormField>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
              <Link
                href="/admin/members"
                className="inline-flex h-[40px] items-center justify-center rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-slate-muted"
              >
                Batal
              </Link>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Mengirim..." : "Simpan anggota"}
              </Button>
            </div>
          </form>
        </Card>

        {provisionMode === "invite" && (
          <Card className="p-6">
            <h2 className="text-[18px] font-bold text-fb-ink">
              Cara aktivasi
            </h2>
            <p className="mt-3 text-[13.5px] leading-relaxed text-fb-ink-secondary">
              Tautan untuk membuat kata sandi akan dikirim ke email anggota.
            </p>
            <p className="mt-3 text-[12.5px] text-fb-ink-secondary">
              Tautan aktivasi hanya bisa dipakai sekali.
            </p>
          </Card>
        )}

        {provisionMode === "direct" && (
          <Card className="p-6">
            <h2 className="text-[18px] font-bold text-fb-ink">Kata sandi awal</h2>
            <p className="mt-3 text-[13.5px] leading-relaxed text-fb-ink-secondary">
              Kata sandi ini digunakan untuk login langsung. Anggota tidak perlu
              mengaktifkan akun melalui tautan.
            </p>
            <p className="mt-3 text-[12.5px] text-fb-ink-secondary">
              Kata sandi minimal 8 karakter sesuai ketentuan keamanan akun.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
