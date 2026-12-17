"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BarChart2,
  Clock,
  FileText,
  Home,
  KeyRound,
  LogOut,
  ScanLine,
  TrendingUp,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Avatar } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { ADMIN_HOME_PATH, buildLoginUrl } from "@/lib/auth-routing";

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
  const { currentUser } = useFlexMeet();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!currentUser) return null;

  return (
    <>
      <header className="sticky top-0 z-30 flex h-[68px] w-full items-center justify-between border-b border-fb-border bg-white px-5 lg:hidden">
        {mode === "brand" ? (
          <>
            <Link href="/dashboard" aria-label="Beranda FlexBox">
              <BrandLogo size="sm" />
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Buka menu akun"
              className="rounded-full transition-transform hover:scale-[1.03]"
            >
              <Avatar initials={currentUser.initials} size="sm" />
            </button>
          </>
        ) : (
          <>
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
                className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[8px] bg-fb-slate-soft text-fb-ink transition-colors hover:bg-slate-200 cursor-pointer"
              >
                <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2} />
              </button>
              <span className="truncate text-[17px] font-bold text-fb-ink">
                {title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Buka menu akun"
              className="rounded-full transition-transform hover:scale-[1.03] cursor-pointer"
            >
              <Avatar initials={currentUser.initials} size="sm" />
            </button>
          </>
        )}
      </header>
      <MemberMobileDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}

function MemberMobileDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, memberStreak, logout } = useFlexMeet();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !currentUser) return null;

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      router.replace("/login");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menu akun anggota"
      className="fixed inset-0 z-50 flex justify-end bg-fb-ink/50 backdrop-blur-[1px] lg:hidden"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-[80%] max-w-[320px] flex-col bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-fb-border px-5 py-4">
          <span className="text-[15px] font-bold text-fb-ink">Akun saya</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-fb-ink-secondary hover:bg-fb-slate-soft"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <div className="flex items-center gap-3 border-b border-fb-border px-5 py-4">
          <Avatar initials={currentUser.initials} size="md" />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-bold text-fb-ink">
              {currentUser.name}
            </p>
            <p className="truncate text-[12px] text-fb-ink-secondary">
              {currentUser.memberCode || "Anggota FlexBox"}
            </p>
          </div>
        </div>

        <nav aria-label="Menu navigasi anggota" className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {MEMBER_DESKTOP_NAV.map((item) => {
            const active = isNavActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={`flex h-[42px] items-center gap-3 rounded-[8px] px-3 text-[14px] transition-colors ${
                  active
                    ? "bg-fb-blue-soft font-bold text-fb-blue"
                    : "font-medium text-fb-ink hover:bg-fb-bg"
                }`}
              >
                <Icon
                  className={`h-[16px] w-[16px] shrink-0 ${
                    active ? "text-fb-blue" : "text-fb-ink-secondary"
                  }`}
                  strokeWidth={1.9}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mx-4 mb-3 rounded-xl border border-fb-border bg-fb-bg px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-fb-ink-secondary">
            Streak saat ini
          </p>
          <p className="mt-1 text-[22px] font-bold leading-none text-fb-navy tabular-nums">
            {memberStreak?.currentStreak ?? 0}{" "}
            <span className="text-[12px] font-normal text-fb-ink-secondary">
              pertemuan berurutan
            </span>
          </p>
        </div>

        <div className="border-t border-fb-border p-4">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2.5 rounded-[10px] border border-fb-border bg-white px-4 py-3 text-[14px] font-bold text-fb-ink transition-colors hover:bg-fb-slate-soft cursor-pointer"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.9} />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
}

const MEMBER_NAV_ITEMS = [
  { label: "Beranda", href: "/dashboard", icon: Home, match: ["/dashboard"] },
  { label: "Scan QR", href: "/scan", icon: ScanLine, match: ["/scan", "/token"] },
  { label: "Rekap", href: "/attendance", icon: Clock, match: ["/attendance"] },
  { label: "Izin", href: "/permissions", icon: FileText, match: ["/permissions"] },
];

const MEMBER_DESKTOP_NAV = [
  { label: "Beranda", href: "/dashboard", icon: Home },
  { label: "Scan QR", href: "/scan", icon: ScanLine },
  { label: "Input token", href: "/token", icon: KeyRound },
  { label: "Rekap absensi", href: "/attendance", icon: Clock },
  { label: "Streak", href: "/streak", icon: TrendingUp },
  { label: "Izin", href: "/permissions", icon: FileText },
];

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/permissions") {
    return pathname === "/permissions" || pathname.startsWith("/permissions/");
  }
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MemberBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi anggota"
      className="fixed bottom-0 left-1/2 z-30 flex h-[76px] w-full max-w-[460px] -translate-x-1/2 items-center justify-around border-t border-fb-border bg-white px-2.5 md:max-w-[720px] lg:hidden"
    >
      {MEMBER_NAV_ITEMS.map((item) => {
        const active = item.match.some((m) => isNavActive(pathname, m));
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-[55px] flex-1 flex-col items-center justify-center gap-1 rounded-[8px] transition-colors ${
              active
                ? "bg-fb-blue-soft text-fb-blue"
                : "text-fb-ink-secondary hover:bg-fb-bg"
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

function MemberDesktopSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, memberStreak, logout } = useFlexMeet();

  if (!currentUser) return null;

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      router.replace("/login");
    }
  };

  return (
    <aside className="hidden w-[252px] shrink-0 border-r border-fb-border bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col xl:w-[268px]">
      <div className="flex h-[76px] items-center px-6">
        <Link href="/dashboard" aria-label="Beranda FlexBox">
          <BrandLogo size="sm" />
        </Link>
      </div>

      <div className="px-6">
        <p className="text-[11px] font-bold tracking-[0.06em] text-fb-ink-secondary">
          RUANG ANGGOTA
        </p>
      </div>

      <nav aria-label="Navigasi anggota desktop" className="mt-3 flex-1 space-y-1 px-3">
        {MEMBER_DESKTOP_NAV.map((item) => {
          const active = isNavActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-[42px] items-center gap-3 rounded-[8px] px-3 text-[14px] transition-colors ${
                active
                  ? "bg-fb-blue-soft font-bold text-fb-blue"
                  : "font-normal text-fb-ink hover:bg-fb-bg"
              }`}
            >
              <Icon
                className={`h-[16px] w-[16px] shrink-0 ${
                  active ? "text-fb-blue" : "text-fb-ink-secondary"
                }`}
                strokeWidth={1.9}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mx-4 mb-4 rounded-[10px] bg-fb-bg p-4">
        <div className="flex items-center gap-2 text-fb-blue">
          <BarChart2 className="h-[15px] w-[15px]" strokeWidth={2} />
          <span className="text-[12px] font-bold">Streak saat ini</span>
        </div>
        <p className="mt-1 text-[26px] font-bold leading-none text-fb-ink">
          {memberStreak?.currentStreak ?? 0}
        </p>
        <p className="mt-1 text-[11.5px] text-fb-ink-secondary">
          pertemuan berurutan
        </p>
      </div>

      <div className="border-t border-fb-border p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5 rounded-[8px] p-1">
            <Avatar initials={currentUser.initials} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-fb-ink">
                {currentUser.name}
              </p>
              <p className="truncate text-[11px] text-fb-ink-secondary">
                {currentUser.memberCode || "Anggota FlexBox"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar"
            aria-label="Keluar dari akun anggota"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-fb-ink-secondary transition-colors hover:bg-fb-slate-soft hover:text-fb-ink cursor-pointer"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.9} />
          </button>
        </div>
      </div>
    </aside>
  );
}

export function MemberShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, hydrated, bootstrapError, retryBootstrap } =
    useFlexMeet();
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!hydrated || bootstrapError) return;
    if (!currentUser) {
      const currentTarget =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : pathname;
      router.replace(buildLoginUrl(currentTarget));
    } else if (currentUser.role === "admin") {
      router.replace(ADMIN_HOME_PATH);
    }
  }, [hydrated, bootstrapError, currentUser, pathname, router]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-fb-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
      </div>
    );
  }

  if (bootstrapError && !currentUser) {
    const handleRetry = async () => {
      setRetrying(true);
      try {
        await retryBootstrap();
      } finally {
        setRetrying(false);
      }
    };
    return (
      <div className="flex min-h-screen items-center justify-center bg-fb-bg px-4">
        <div className="w-full max-w-[440px] rounded-[12px] border border-fb-border bg-white p-6 text-center">
          <h1 className="text-[20px] font-bold leading-snug text-fb-ink">
            Data gagal dimuat
          </h1>
          <p className="mt-2 text-[13px] text-fb-ink-secondary">{bootstrapError}</p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleRetry}
              disabled={retrying}
              className="inline-flex h-[44px] items-center justify-center rounded-[8px] bg-fb-navy px-5 text-[14px] font-bold text-white transition-colors hover:bg-fb-navy-hover disabled:opacity-60 cursor-pointer"
            >
              {retrying ? "Mencoba lagi…" : "Coba lagi"}
            </button>
            <Link
              href="/login"
              className="inline-flex h-[44px] items-center justify-center rounded-[8px] border border-fb-border px-5 text-[14px] font-bold text-fb-ink transition-colors hover:bg-fb-bg"
            >
              Masuk ulang
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-fb-bg px-4">
        <div className="text-center">
          <p className="text-[13px] text-fb-ink-secondary">Mengalihkan ke halaman masuk…</p>
          <Link
            href="/login"
            className="mt-2 inline-block text-[12px] font-bold text-fb-blue hover:underline"
          >
            Masuk sekarang
          </Link>
        </div>
      </div>
    );
  }

  if (currentUser.role === "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-fb-bg px-4">
        <p className="text-[13px] text-fb-ink-secondary">
          Mengalihkan ke dashboard admin…
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-fb-bg/60 lg:bg-fb-bg">
      <div className="relative mx-auto flex min-h-screen w-full max-w-[460px] flex-col bg-fb-bg md:max-w-[720px] md:border-x md:border-fb-border md:shadow-sm lg:max-w-none lg:flex-row lg:border-0 lg:shadow-none">
        <MemberDesktopSidebar />
        <div className="relative flex min-h-screen w-full min-w-0 flex-col bg-fb-bg lg:flex-1">
          <div className="member-content flex-1 pb-[92px] lg:pb-0">{children}</div>
          <MemberBottomNav />
        </div>
      </div>
    </div>
  );
}