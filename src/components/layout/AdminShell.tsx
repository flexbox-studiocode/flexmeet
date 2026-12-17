"use client";

import React, { useEffect, useState } from "react";
import { NavDrawer } from "./NavDrawer";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart2,
  Calendar,
  Clock,
  FileText,
  Home,
  LogOut,
  Menu,
  ScanLine,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Avatar } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { ADMIN_HOME_PATH, buildLoginUrl } from "@/lib/auth-routing";

const ADMIN_NAV = [
  { label: "Ringkasan", href: "/admin/dashboard", icon: Home, crumb: "Ringkasan" },
  { label: "Pertemuan", href: "/admin/meetings", icon: Calendar, crumb: "Pertemuan" },
  { label: "Kontrol absensi", href: "/admin/attendance", icon: ScanLine, crumb: "Kontrol absensi" },
  { label: "Anggota", href: "/admin/members", icon: Users, crumb: "Anggota" },
  { label: "Rekap kehadiran", href: "/admin/records", icon: FileText, crumb: "Rekap kehadiran" },
  { label: "Pengajuan izin", href: "/admin/permissions", icon: Clock, crumb: "Pengajuan izin" },
  { label: "Laporan", href: "/admin/reports", icon: BarChart2, crumb: "Laporan" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    state,
    activeSession,
    currentUser,
    logout,
    hydrated,
    bootstrapError,
    retryBootstrap,
  } = useFlexMeet();
  const pendingLeaveCount = state.leaveRequests.filter(
    (lr) => lr.status === "pending"
  ).length;
  const hasOpenSession = activeSession?.status === "open";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [todayLabel, setTodayLabel] = useState("");
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    setTodayLabel(
      new Intl.DateTimeFormat("id-ID", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date())
    );
  }, []);

  useEffect(() => {
    if (hydrated && !bootstrapError && !currentUser) {
      const rawTarget =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : pathname;
      const currentTarget =
        rawTarget === "/admin" || rawTarget.startsWith("/admin?")
          ? ADMIN_HOME_PATH
          : rawTarget;
      router.replace(buildLoginUrl(currentTarget));
    }
  }, [hydrated, bootstrapError, currentUser, pathname, router]);

  const adminUser = currentUser?.role === "admin" ? currentUser : null;

  const currentNav =
    ADMIN_NAV.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
    ) || ADMIN_NAV[0];

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      router.replace("/login");
    }
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-fb-bg">
        <div role="status" aria-label="Memuat ruang admin" className="h-8 w-8 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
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
            Data admin gagal dimuat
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

  if (!adminUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-fb-bg px-4">
        <div className="w-full max-w-[440px] rounded-[12px] border border-fb-border bg-white p-6 text-center">
          <h1 className="text-[20px] font-bold leading-snug text-fb-ink">
            Akses ditolak
          </h1>
          <p className="mt-2 text-[13px] text-fb-ink-secondary">
            Halaman ini hanya dapat diakses oleh admin FlexBox.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex h-[44px] items-center justify-center rounded-[8px] bg-fb-navy px-5 text-[14px] font-bold text-white transition-colors hover:bg-fb-navy-hover"
          >
            Kembali ke beranda
          </Link>
        </div>
      </div>
    );
  }

  // Presentation mode renders full-bleed for projectors without sidebar chrome,
  // while still inheriting AdminShell's authentication and admin RBAC guards.
  if (/^\/admin\/meetings\/[^/]+\/presentation\/?$/.test(pathname)) {
    return <>{children}</>;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-[88px] items-center justify-between px-6">
        <Link
          href="/admin/dashboard"
          onClick={() => setDrawerOpen(false)}
          aria-label="Dashboard Admin FlexBox"
        >
          <BrandLogo size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Tutup menu"
          className="inline-flex h-11 w-11 items-center justify-center rounded-md text-fb-ink-secondary hover:bg-fb-bg md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-6">
        <p className="text-[11px] font-bold tracking-[0.04em] text-fb-ink-secondary">
          FLEXMEET / ADMIN
        </p>
      </div>

      <nav aria-label="Navigasi admin" className="workspace-nav mt-3 flex-1 space-y-1 px-4">
        {ADMIN_NAV.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              aria-current={active ? "page" : undefined}
              className={`flex h-[45px] items-center gap-3 rounded-[8px] px-3 text-[14px] transition-colors ${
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
              <span className="truncate flex-1">{item.label}</span>
              {item.href === "/admin/permissions" && pendingLeaveCount > 0 && (
                <span
                  aria-hidden="true"
                  title={`${pendingLeaveCount} pengajuan menunggu`}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 text-[11px] font-bold text-amber-800 tabular-nums"
                >
                  {pendingLeaveCount}
                </span>
              )}
              {item.href === "/admin/attendance" && hasOpenSession && (
                <span
                  aria-hidden="true"
                  title="Ada sesi absensi aktif"
                  className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-200"
                />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-fb-border p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar initials={adminUser.initials} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-fb-ink">
                {adminUser.name}
              </p>
              <p className="truncate text-[11px] text-fb-ink-secondary">
                Admin FlexBox
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar"
            aria-label="Keluar dari akun admin"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-fb-ink-secondary transition-colors hover:bg-fb-slate-soft hover:text-fb-ink cursor-pointer"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.9} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-fb-bg">
      <a className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3" href="#main-content">Lewati navigasi</a>
      <aside className="hidden md:sticky md:top-0 md:block md:h-screen md:w-[208px] lg:w-[244px] shrink-0 border-r border-fb-border bg-white">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {drawerOpen && (
        <NavDrawer label="Menu navigasi admin" onClose={()=>setDrawerOpen(false)}>
          {sidebarContent}
        </NavDrawer>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-nav sticky top-0 z-20 flex h-[62px] items-center justify-between border-b border-fb-border bg-white px-4 md:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] bg-fb-slate-soft text-fb-ink md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-[13px] text-fb-ink-secondary">
              <span className="font-bold text-fb-ink">FlexMeet</span><span className="hidden sm:inline"><span className="mx-2 text-fb-ink-muted">/</span>{currentNav.crumb}</span>
            </p>
          </div>
          <div className="hidden shrink-0 items-center gap-2 text-[13px] min-[370px]:flex text-fb-ink-secondary">
            <Calendar className="h-[15px] w-[15px] text-fb-ink-secondary" strokeWidth={1.8} />
            <span className="hidden lg:inline">{todayLabel} · WIB</span>
            <span className="lg:hidden">{todayLabel}</span>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 md:px-7 md:py-8 xl:px-11">
          {children}
        </main>
      </div>
    </div>
  );
}
