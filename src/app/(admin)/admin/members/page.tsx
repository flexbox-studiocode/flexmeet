"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusBadge, accountBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { accountStatusLabel } from "@/lib/format";
import { MemberIdentityCardDialog } from "@/components/members/MemberIdentityCardDialog";

export default function AdminMembersPage() {
  const { state } = useFlexMeet();
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "invited" | "suspended">("all");

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = state.users.filter((u) => u.role === "member");
    let filtered = list;
    if (statusFilter !== "all") {
      filtered = filtered.filter((u) => u.accountStatus === statusFilter);
    }
    if (!q) return filtered;
    return filtered.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.memberCode || "").toLowerCase().includes(q)
    );
  }, [state.users, query, statusFilter]);

  const members = useMemo(
    () => (showAll || query.trim() ? filteredMembers : filteredMembers.slice(0, 8)),
    [filteredMembers, showAll, query]
  );

  const totalFilteredMembers = filteredMembers.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Anggota
          </h1>
          <p className="mt-1 text-[14px] text-fb-ink-secondary">
            Kelola akun, aktivasi, dan keanggotaan FlexBox.
          </p>
        </div>

        <Link
          href="/admin/members/new"
          className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[8px] bg-fb-navy px-5 text-[14px] font-bold text-white transition-colors hover:bg-fb-navy-hover self-start sm:self-auto"
        >
          <Plus className="h-[16px] w-[16px]" strokeWidth={2.2} />
          <span>Buat akun anggota</span>
        </Link>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-fb-border px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Daftar anggota
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["all", "Semua"],
                ["active", "Aktif"],
                ["invited", "Diundang"],
                ["suspended", "Ditangguhkan"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={statusFilter === value}
                onClick={() => {
                  setStatusFilter(value);
                  setShowAll(false);
                }}
                className={
                  statusFilter === value
                    ? "h-[38px] rounded-[8px] bg-fb-navy px-3.5 text-[13px] font-semibold text-white transition-colors cursor-pointer"
                    : "h-[38px] rounded-[8px] border border-fb-border bg-white px-3.5 text-[13px] font-medium text-fb-ink transition-colors hover:bg-fb-slate-muted cursor-pointer"
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-[240px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fb-ink-secondary"
              strokeWidth={1.9}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau kode..."
              aria-label="Cari anggota"
              className="h-[38px] w-full rounded-[8px] border border-fb-border bg-white pl-9 pr-3 text-[13px] text-fb-ink placeholder:text-fb-ink-secondary focus:border-fb-blue focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-fb-slate-soft text-[12px] font-bold text-fb-ink-secondary">
                <th className="px-6 font-bold">Nama</th>
                <th className="px-4 font-bold">Email</th>
                <th className="px-4 font-bold">Kode</th>
                <th className="px-4 font-bold">Status akun</th>
                <th className="px-6 font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fb-border text-[13.5px]">
              {members.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-8 text-center text-fb-ink-secondary"
                  >
                    Tidak ada anggota yang cocok dengan pencarian.
                  </td>
                </tr>
              ) : (
                members.map((member) => (
                  <tr
                    key={member.id}
                    className="h-[62px] bg-white transition-colors hover:bg-slate-50"
                  >
                    <td className="px-6 font-bold text-fb-ink">
                      {member.name}
                    </td>
                    <td className="px-4 text-fb-ink-secondary">{member.email}</td>
                    <td className="px-4 text-fb-ink-secondary">
                      {member.memberCode || "—"}
                    </td>
                    <td className="px-4">
                      <StatusBadge tone={accountBadgeTone(member.accountStatus)}>
                        {accountStatusLabel(member.accountStatus)}
                      </StatusBadge>
                    </td>
                    <td className="px-6">
                      <div className="flex items-center gap-4">
                        <MemberIdentityCardDialog
                          memberId={member.id}
                          triggerLabel="Kartu"
                          triggerClassName="font-bold text-fb-blue hover:underline cursor-pointer"
                        />
                        <Link
                          href={`/admin/members/${member.id}`}
                          className="font-bold text-fb-blue hover:underline"
                        >
                          Kelola →
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!query.trim() && totalFilteredMembers > 8 && (
          <div className="border-t border-fb-border px-6 py-3 text-center">
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="text-[13px] font-bold text-fb-blue hover:underline cursor-pointer"
            >
              {showAll
                ? "Tampilkan lebih ringkas"
                : `Lihat seluruh ${totalFilteredMembers} anggota`}
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
