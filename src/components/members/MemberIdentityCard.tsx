"use client";

import React, { useMemo } from "react";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Avatar } from "@/components/ui/Card";
import { Card } from "@/components/ui/Card";
import { accountStatusLabel } from "@/lib/format";
import { ID1_MM } from "@/lib/card/export";
import { usePrivateImage } from "@/lib/api/private-image";
import type { UserAccount } from "@/lib/types";

interface MemberIdentityCardProps {
  memberId?: string;
}

/**
 * Kartu identitas digital anggota FlexBox dalam format ID-1 landscape
 * (85,60 × 53,98 mm). Menampilkan sisi depan dan belakang dari data aktual.
 */
export function MemberIdentityCard({ memberId }: MemberIdentityCardProps) {
  const { state, currentUser } = useFlexMeet();

  const member = useMemo<UserAccount | null>(() => {
    if (memberId) {
      return state.users.find((u) => u.id === memberId) ?? null;
    }
    return currentUser;
  }, [memberId, state.users, currentUser]);

  if (!member) {
    return (
      <Card className="p-6 text-center text-[14px] text-fb-ink-secondary">
        Data anggota tidak ditemukan.
      </Card>
    );
  }

  const issuedDate = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-4">
      <FrontCard member={member} />
      <BackCard member={member} issuedDate={issuedDate} />
      <p className="text-center text-[11px] text-fb-ink-secondary">
        Ukuran ID-1 landscape · {ID1_MM.width} × {ID1_MM.height} mm
      </p>
    </div>
  );
}

function FrontCard({ member }: { member: UserAccount }) {
  const { src: avatarSrc } = usePrivateImage(member.avatarUrl, member.updatedAt);
  return (
    <div
      className="relative aspect-[85.6/53.98] w-full overflow-hidden rounded-[14px] bg-gradient-to-br from-[#1e4484] via-[#162c52] to-[#0d1b33] p-4 text-white shadow-lg"
      aria-label="Sisi depan kartu identitas"
    >
      {/* Decorative geometric stripes */}
      <div className="pointer-events-none absolute -right-16 -top-16 h-[180px] w-[180px] rounded-full bg-white/5" />
      <div className="pointer-events-none absolute -bottom-20 -left-10 h-[140px] w-[140px] rounded-full bg-white/5" />

      <div className="relative flex items-start justify-between">
        <div className="inline-flex items-center rounded-lg bg-white/95 px-2.5 py-1 shadow-xs">
          <BrandLogo size="sm" />
        </div>
      </div>

      <div className="relative mt-2 flex items-center gap-3">
        <div className="flex h-[64px] w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/70 bg-fb-blue">
          {avatarSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarSrc}
              alt={`Foto ${member.name}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <Avatar initials={member.initials} size="md" className="bg-transparent text-white" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold leading-tight text-white">
            {member.name}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-fb-blue-light">
            FlexBox Member
          </p>
        </div>
      </div>

      <div className="relative mt-3 flex items-end justify-between">
        <div>
          <p className="text-[9px] uppercase tracking-[0.08em] text-[#9db4d6]">
            Member Code
          </p>
          <p className="text-[15px] font-bold text-white">
            {member.memberCode || "—"}
          </p>
        </div>
        <span className="rounded-full bg-fb-blue-light px-2.5 py-0.5 text-[10px] font-bold text-fb-ink">
          {accountStatusLabel(member.accountStatus)}
        </span>
      </div>
    </div>
  );
}

function BackCard({
  member,
  issuedDate,
}: {
  member: UserAccount;
  issuedDate: string;
}) {
  return (
    <div
      className="relative aspect-[85.6/53.98] w-full overflow-hidden rounded-[14px] bg-gradient-to-br from-[#0d1b33] via-[#162c52] to-[#1e4484] p-4 text-white shadow-lg"
      aria-label="Sisi belakang kartu identitas"
    >
      <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:repeating-linear-gradient(45deg,transparent,transparent_10px,rgba(255,255,255,0.08)_10px,rgba(255,255,255,0.08)_20px)]" />

      <div className="relative flex h-full flex-col justify-between">
        <div>
          <p className="text-[9px] uppercase tracking-[0.08em] text-[#9db4d6]">
            Email
          </p>
          <p className="truncate text-[13px] font-semibold text-white">
            {member.email}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[9px] uppercase tracking-[0.08em] text-[#9db4d6]">
              Status
            </p>
            <p className="text-[13px] font-bold text-white">
              {accountStatusLabel(member.accountStatus)}
            </p>
          </div>
          <div>
            <p className="text-[9px] uppercase tracking-[0.08em] text-[#9db4d6]">
              Terbit
            </p>
            <p className="text-[13px] font-bold text-white">{issuedDate}</p>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <p className="text-[10px] font-semibold text-fb-blue-light">
            FlexBox Studio · Kartu Anggota
          </p>
          <p className="text-[9px] text-[#9db4d6]">
            {member.memberCode || "—"}
          </p>
        </div>
      </div>
    </div>
  );
}
