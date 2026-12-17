"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormField, PasswordInput, TextInput } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge, accountBadgeTone } from "@/components/ui/StatusBadge";
import { MemberAvatarUpload } from "@/components/members/MemberAvatarUpload";
import { MemberIdentityCardDialog } from "@/components/members/MemberIdentityCardDialog";
import { createMemberSchema, emptyToUndefined } from "@/lib/validation";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { accountStatusLabel } from "@/lib/format";
import { z } from "zod";

type EditMemberValues = z.infer<typeof createMemberSchema>;

// Skema reset oleh admin (tanpa kata sandi lama) — sejalan dengan
// `changePasswordSchema`; halaman detail admin tidak menyimpan skema ini di
// `validation.ts` karena hanya dipakai di sini.
const resetPasswordSchema = z
  .object({
    newPassword: z.string().min(8, "Kata sandi baru minimal 8 karakter."),
    confirmNewPassword: z.string().min(1, "Ulangi kata sandi baru."),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Konfirmasi kata sandi baru tidak cocok.",
    path: ["confirmNewPassword"],
  });

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export default function AdminManageMemberPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { state, updateMember, setMemberStatus, setMemberPassword, showToast } =
    useFlexMeet();

  const member = state.users.find((u) => u.id === params.id);

  const [justSuspended, setJustSuspended] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EditMemberValues>({
    resolver: zodResolver(createMemberSchema),
    defaultValues: {
      name: member?.name || "",
      email: member?.email || "",
      // Kode anggota opsional: kosong → undefined agar lolos skema.
      memberCode: member?.memberCode || undefined,
    },
  });

  useEffect(() => {
    if (member) {
      reset({
        name: member.name,
        email: member.email,
        memberCode: member.memberCode || undefined,
      });
    }
  }, [member?.id, member?.name, member?.email, member?.memberCode, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  const {
    register: registerReset,
    handleSubmit: handleResetSubmit,
    reset: resetResetForm,
    formState: { errors: resetErrors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmNewPassword: "" },
  });

  const [pendingReset, setPendingReset] = useState<ResetPasswordValues | null>(
    null
  );
  const [resetBusy, setResetBusy] = useState(false);

  if (!member) {
    return (
      <Card className="space-y-4 p-6 text-center text-[14px] text-fb-ink-secondary">
        <p>Anggota tidak ditemukan.</p>
        <div>
          <Link
            href="/admin/members"
            className="inline-flex h-[40px] items-center justify-center rounded-[8px] border border-fb-border px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-bg"
          >
            Kembali ke daftar anggota
          </Link>
        </div>
      </Card>
    );
  }

  const onSubmit = async (values: EditMemberValues) => {
    setServerError(null);
    try {
      await updateMember({
        memberId: member.id,
        name: values.name,
        email: values.email,
        memberCode: values.memberCode || undefined,
      });
      showToast("Data anggota diperbarui", values.name);
      router.push("/admin/members");
    } catch (err) {
      setServerError(apiErrorMessage(err));
    }
  };

  const handleSuspend = async () => {
    if (statusBusy) return;
    setStatusBusy(true);
    try {
      await setMemberStatus(member.id, "suspended");
      setJustSuspended(true);
      showToast("Akun ditangguhkan", `Akses ${member.name} telah dicabut.`);
    } catch (err) {
      showToast("Gagal menangguhkan akun", apiErrorMessage(err));
    } finally {
      setStatusBusy(false);
    }
  };

  const handleReactivate = async () => {
    if (statusBusy) return;
    setStatusBusy(true);
    try {
      await setMemberStatus(member.id, "active");
      setJustSuspended(false);
      showToast("Akun diaktifkan kembali", `${member.name} dapat masuk kembali.`);
    } catch (err) {
      showToast("Gagal mengaktifkan akun", apiErrorMessage(err));
    } finally {
      setStatusBusy(false);
    }
  };

  const confirmResetPassword = async () => {
    if (!pendingReset || resetBusy) return;
    setResetBusy(true);
    try {
      await setMemberPassword(member.id, pendingReset.newPassword);
      resetResetForm();
      setPendingReset(null);
      showToast("Kata sandi direset", `${member.name} harus login kembali.`);
    } catch (err) {
      showToast("Gagal mereset kata sandi", apiErrorMessage(err));
    } finally {
      setResetBusy(false);
    }
  };

  const resetPasswordCard = (
    <Card className="p-6">
      <h2 className="text-[18px] font-bold text-fb-ink">Reset kata sandi</h2>
      <p className="mt-1 text-[13px] text-fb-ink-secondary">
        Anggota akan keluar dari semua perangkat dan harus login dengan kata sandi baru.
      </p>
      <form
        className="mt-4 space-y-4"
        noValidate
        onSubmit={handleResetSubmit((values) => setPendingReset(values))}
      >
        <FormField
          label="Kata sandi baru"
          htmlFor="reset-member-password"
          error={resetErrors.newPassword?.message}
        >
          <PasswordInput
            id="reset-member-password"
            autoComplete="new-password"
            {...registerReset("newPassword")}
          />
        </FormField>
        <FormField
          label="Konfirmasi kata sandi baru"
          htmlFor="reset-member-password-confirm"
          error={resetErrors.confirmNewPassword?.message}
        >
          <PasswordInput
            id="reset-member-password-confirm"
            autoComplete="new-password"
            {...registerReset("confirmNewPassword")}
          />
        </FormField>
        <Button type="submit" fullWidth size="sm">
          Reset kata sandi
        </Button>
      </form>
    </Card>
  );

  const resetPasswordDialog = (
    <Modal
      open={pendingReset !== null}
      onClose={() => !resetBusy && setPendingReset(null)}
      title="Reset kata sandi anggota?"
      description={`Semua sesi ${member.name} akan dihapus. Tindakan ini tidak dapat dibatalkan.`}
    >
      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={resetBusy}
          onClick={() => setPendingReset(null)}
        >
          Batal
        </Button>
        <Button type="button" size="sm" disabled={resetBusy} onClick={confirmResetPassword}>
          {resetBusy ? "Mereset..." : "Ya, reset"}
        </Button>
      </div>
    </Modal>
  );

  // Figma 1:2528 — Akun ditangguhkan
  if (member.accountStatus === "suspended" || justSuspended) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Akun ditangguhkan
          </h1>
          <p className="mt-1 text-[14px] text-fb-ink-secondary">
            Akses {member.name} sudah ditangguhkan.
          </p>
        </div>

        <Card className="max-w-[540px] p-6">
          <StatusBadge tone="muted">Ditangguhkan</StatusBadge>
          <h2 className="mt-4 text-[22px] font-bold text-fb-ink">
            {member.name}
            {member.memberCode ? ` · ${member.memberCode}` : ""}
          </h2>
          <p className="mt-2 text-[13.5px] text-fb-ink-secondary">
            Akun dapat digunakan kembali setelah diaktifkan oleh admin.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/admin/members">
              <Button variant="secondary" size="sm">
                Kembali
              </Button>
            </Link>
            <Button
              size="sm"
              disabled={statusBusy}
              onClick={handleReactivate}
            >
              {statusBusy ? "Mengaktifkan..." : "Aktifkan kembali"}
            </Button>
            <MemberIdentityCardDialog memberId={member.id} />
          </div>
        </Card>
      </div>
    );
  }

  // Figma 1:2463 — Kelola anggota · Aktif
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
          Kelola anggota
        </h1>
        <p className="mt-1 text-[14px] text-fb-ink-secondary">
          Kelola data akun dan akses {member.name}.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_310px] lg:items-start">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">Data anggota</h2>

          {serverError && (
            <div
              role="alert"
              className="mt-4 rounded-[8px] border border-fb-border bg-fb-slate-muted px-4 py-3 text-[13px] text-fb-ink"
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
              htmlFor="edit-member-name"
              error={errors.name?.message}
            >
              <TextInput id="edit-member-name" {...register("name")} />
            </FormField>

            <FormField
              label="Email"
              htmlFor="edit-member-email"
              error={errors.email?.message}
            >
              <TextInput
                id="edit-member-email"
                type="email"
                {...register("email")}
              />
            </FormField>

            <FormField
              label="Kode anggota (opsional)"
              htmlFor="edit-member-code"
              error={errors.memberCode?.message}
            >
              <TextInput
                id="edit-member-code"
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
                {isSubmitting ? "Menyimpan..." : "Simpan perubahan"}
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-5">
          <Card className="p-6">
            <h2 className="text-[18px] font-bold text-fb-ink">Foto avatar</h2>
            <p className="mt-1 mb-4 text-[13px] text-fb-ink-secondary">
              Format JPEG, PNG, atau WebP dengan ukuran maksimal 5 MB.
            </p>
            <MemberAvatarUpload
              memberId={member.id}
              name={member.name}
              initials={member.initials}
              avatarUrl={member.avatarUrl}
            />
          </Card>

          {resetPasswordCard}

          <Card className="p-6">
            <h2 className="text-[18px] font-bold text-fb-ink">Status akun</h2>
            <div className="mt-3">
              <StatusBadge
                tone={accountBadgeTone(member.accountStatus)}
                minWidth={false}
                className="px-4"
              >
                {accountStatusLabel(member.accountStatus)}
              </StatusBadge>
            </div>
            <p className="mt-3 text-[13px] text-fb-ink-secondary">
              {member.accountStatus === "active"
                ? "Akun dapat masuk dan melakukan check-in."
                : "Anggota belum menyelesaikan aktivasi akun."}
            </p>

            <div className="mt-5 space-y-2.5">
              {member.accountStatus === "invited" && (
                <Button
                  fullWidth
                  size="sm"
                  disabled={statusBusy}
                  onClick={handleReactivate}
                >
                  Aktifkan akun
                </Button>
              )}
              <Button
                variant="soft"
                fullWidth
                size="sm"
                disabled={statusBusy}
                onClick={handleSuspend}
              >
                Tangguhkan akun
              </Button>
            </div>
          </Card>
        </div>
      </div>
      {resetPasswordDialog}
      <MemberIdentityCardDialog memberId={member.id} />
    </div>
  );
}
