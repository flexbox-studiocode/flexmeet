"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Clock, FileText, Home, User } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Avatar } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";

interface MemberHeaderProps {
  mode?: "brand" | "subpage";
  title?: string;
  backHref?: string;
}

export function MemberHeader({
  mode = "subpage",
  title = "",
  backHref,
}: MemberHeaderProps) {
  const router = useRouter();
  const { currentUser, state } = useFlexMeet();
  const displayUser =
    currentUser?.role === "member"
      ? currentUser
      : state.users.find((u) => u.id === "usr-nara") || state.users[1];

  return (
    <header className="sticky top-0 z-30 flex h-[68px] w-full items-center justify-between border-b border-[#d8e2f2] bg-white px-5">
      {mode === "brand" ? (
        <>
          <Link href="/dashboard" aria-label="Beranda FlexBox">
            <BrandLogo size="sm" />
          </Link>
          <Link
            href="/profile"
            aria-label={`Profil ${displayUser?.name || "Anggota"}`}
            className="rounded-full transition-transform hover:scale-[1.03]"
          >
            <Avatar initials={displayUser?.initials || "NP"} size="sm" />
          </Link>
        </>
      ) : (
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (backHref) {
                router.push(backHref);
              } else {
                router.back();
              }
            }}
            aria-label="Kembali"
            className="inline-flex h-[41px] w-[41px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#162644] transition-colors hover:bg-[#dce7f7] cursor-pointer"
          >
            <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>
          <span className="truncate text-[17px] font-bold text-[#162644]">
            {title}
          </span>
        </div>
      )}
    </header>
  );
}

const MEMBER_NAV_ITEMS = [
  { label: "Beranda", href: "/dashboard", icon: Home, match: ["/dashboard"] },
  { label: "Rekap", href: "/attendance", icon: Clock, match: ["/attendance"] },
  { label: "Izin", href: "/permissions", icon: FileText, match: ["/permissions"] },
  { label: "Profil", href: "/profile", icon: User, match: ["/profile"] },
];

export function MemberBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi anggota"
      className="fixed bottom-0 left-1/2 z-30 flex h-[76px] w-full max-w-[460px] -translate-x-1/2 items-center justify-around border-t border-[#d8e2f2] bg-white px-2.5"
    >
      {MEMBER_NAV_ITEMS.map((item) => {
        const isActive = item.match.some(
          (prefix) =>
            pathname === prefix ||
            (prefix !== "/dashboard" &&
              pathname.startsWith(`${prefix}/`) &&
              !pathname.startsWith("/permissions/new") &&
              !pathname.startsWith("/permissions/submitted") &&
              !pathname.startsWith("/profile/password") &&
              !pathname.startsWith("/permissions/lr-"))
        );
        const exactTabActive =
          (item.href === "/dashboard" && pathname === "/dashboard") ||
          (item.href === "/attendance" && pathname === "/attendance") ||
          (item.href === "/permissions" && pathname === "/permissions") ||
          (item.href === "/profile" && pathname === "/profile");
        const active = exactTabActive || (isActive && item.href !== "/dashboard");
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-[55px] flex-1 flex-col items-center justify-center gap-1 rounded-[8px] transition-colors ${
              active
                ? "bg-[#deebff] text-[#2052a0]"
                : "text-[#4a5d7a] hover:bg-[#f3f6fc]"
            }`}
          >
            <Icon className="h-[17px] w-[17px]" strokeWidth={1.9} />
            <span className="text-[11px] font-bold leading-none">
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function MemberShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen w-full bg-[#e9effa]/60">
      <div className="relative mx-auto flex min-h-screen w-full max-w-[460px] flex-col bg-[#f3f6fc] md:border-x md:border-[#d8e2f2] md:shadow-sm">
        <div className="flex-1 pb-[92px]">{children}</div>
        <MemberBottomNav />
      </div>
    </div>
  );
}
