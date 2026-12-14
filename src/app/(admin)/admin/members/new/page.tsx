"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormField, TextInput } from "@/components/ui/FormControls";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createMemberSchema, emptyToUndefined } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import type { UserAccount } from "@/lib/types";
import type { z } from "zod";

type CreateMemberValues = z.infer<typeof createMemberSchema>;

export default function AdminCreateMemberPage() {
  const { createMember, showToast } = useFlexMeet();
  const [createdMember, setCreatedMember] = useState<UserAccount | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateMemberValues>({
    resolver: zodResolver(createMemberSchema),
    defaultValues: {
      name: "",
      email: "",
      // Kode anggota opsional: nilai kosong dibiarkan undefined agar tidak
      // ditolak skema, sesuai `setValueAs` pada field di bawah.
      memberCode: undefined,
    },
  });

  const onSubmit = async (values: CreateMemberValues) => {
    setServerError(null);
    try {
      const created = await createMember({
        name: values.name,
        email: values.email,
        memberCode: values.memberCode || undefined,
      });
      setCreatedMember(created);
      showToast("Akun anggota dibuat", `Tautan aktivasi dikirim ke ${created.email}`);
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Gagal membuat akun anggota."
      );
    }
  };

  // Figma 1:2580 — Aktivasi dikirim
  if (createdMember) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Aktivasi dikirim
          </h1>
          <p className="mt-1 text-[14px] text-[#4a5d7a]">
            Akun anggota berhasil dibuat.
          </p>
        </div>

        <Card className="max-w-[540px] p-6">
          <StatusBadge tone="mid">Menunggu aktivasi</StatusBadge>
          <h2 className="mt-4 text-[22px] font-bold text-[#162644]">
            Undangan untuk {createdMember.name}
          </h2>
          <p className="mt-2 text-[13.5px] text-[#4a5d7a]">
            Tautan aktivasi dikirim ke {createdMember.email}.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/admin/members">
              <Button size="sm">Kembali ke daftar anggota</Button>
            </Link>
            <Link
              href={`/activate?email=${encodeURIComponent(createdMember.email)}`}
            >
              <Button variant="secondary" size="sm">
                Lihat alur aktivasi
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  // Figma 1:2400 — Buat akun anggota
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Buat akun anggota
        </h1>
        <p className="mt-1 text-[14px] text-[#4a5d7a]">
          Siapkan akun yang kemudian diaktifkan oleh anggota.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_310px] lg:items-start">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-[#162644]">Data anggota</h2>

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
              label="Kode anggota (opsional)"
              htmlFor="member-code"
              error={errors.memberCode?.message}
            >
              <TextInput
                id="member-code"
                placeholder="FB-025"
                {...register("memberCode", { setValueAs: emptyToUndefined })}
              />
            </FormField>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
              <Link href="/admin/members">
                <Button variant="secondary" size="sm">
                  Batal
                </Button>
              </Link>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Mengirim..." : "Buat & kirim aktivasi"}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Cara aktivasi
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-[#4a5d7a]">
            Tautan untuk membuat kata sandi akan dikirim ke email anggota.
          </p>
          <p className="mt-3 text-[12.5px] text-[#4a5d7a]">
            Tautan aktivasi hanya bisa dipakai sekali.
          </p>
        </Card>
      </div>
    </div>
  );
}
