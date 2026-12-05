"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Avatar, Card } from "@/components/ui/Card";
import { FormField, TextInput } from "@/components/ui/FormControls";
import { profileSchema } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import type { z } from "zod";

type ProfileFormValues = z.infer<typeof profileSchema>;

export default function MemberProfilePage() {
  const router = useRouter();
  const { state, currentUser, updateProfile, logout, showToast } =
    useFlexMeet();

  const member =
    currentUser?.role === "member"
      ? currentUser
      : state.users.find((u) => u.id === "usr-nara") || state.users[1];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: member.name,
      email: member.email,
    },
  });

  useEffect(() => {
    reset({ name: member.name, email: member.email });
  }, [member.name, member.email, reset]);

  const onSubmit = async (values: ProfileFormValues) => {
    await updateProfile(values.name, values.email);
    showToast("Perubahan profil disimpan");
  };

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <div>
      <MemberHeader title="Profil" backHref="/dashboard" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Akun saya
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Kelola informasi dan keamanan akun.
        </p>

        {/* Identity Card — Figma 1:733 */}
        <Card className="mt-5 flex items-center gap-4 p-4">
          <Avatar initials={member.initials} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-[18px] font-bold text-[#162644]">
              {member.name}
            </p>
            <p className="mt-0.5 text-[13px] text-[#4a5d7a]">
              Anggota · {member.memberCode || "FB-024"}
            </p>
          </div>
        </Card>

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="mt-6 space-y-5"
        >
          <FormField
            label="Nama lengkap"
            htmlFor="profile-name"
            error={errors.name?.message}
          >
            <TextInput id="profile-name" {...register("name")} />
          </FormField>

          <FormField
            label="Email akun"
            htmlFor="profile-email"
            error={errors.email?.message}
          >
            <TextInput
              id="profile-email"
              type="email"
              {...register("email")}
            />
          </FormField>

          <div className="space-y-3 pt-2">
            <Button type="submit" fullWidth disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan..." : "Simpan perubahan"}
            </Button>

            <Link
              href="/profile/password"
              className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
            >
              <KeyRound
                className="absolute left-4 h-[15px] w-[15px] text-[#162644]"
                strokeWidth={2}
              />
              <span>Ubah kata sandi</span>
            </Link>
          </div>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={handleLogout}
            className="text-[14px] font-bold text-[#162644] transition-colors hover:text-[#2052a0] cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </main>
    </div>
  );
}
