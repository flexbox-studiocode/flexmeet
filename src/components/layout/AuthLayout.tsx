import { Clock, FileCheck2, ScanLine } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

const HIGHLIGHTS = [
  { icon: ScanLine, label: "Check-in QR & token instan" },
  { icon: Clock, label: "Penutupan otomatis sesuai jadwal WIB" },
  { icon: FileCheck2, label: "Rekap kehadiran & izin terintegrasi" },
];

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-dvh w-full bg-white lg:grid-cols-2 lg:p-4">
      <section className="auth-art relative hidden flex-col justify-between overflow-hidden rounded-3xl p-12 text-white lg:flex xl:p-16">
        <div className="inline-flex w-fit items-center gap-2.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold tracking-tight backdrop-blur-sm">
          <ScanLine className="size-4 text-sky-300" aria-hidden />
          <span>FlexMeet · Absensi Internal</span>
        </div>

        <div className="max-w-lg">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-sky-300">
            FlexBox Studio
          </p>
          <h2 className="mt-4 text-4xl font-bold leading-[1.14] tracking-[-0.035em] xl:text-5xl">
            Satu kali pindai,<br />kehadiran langsung tercatat.
          </h2>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-slate-200/90">
            Kelola jadwal pertemuan, absensi QR secara real-time, pengajuan izin,
            dan rekap tim FlexBox dalam satu ruang kerja yang rapi.
          </p>

          <ul className="mt-8 space-y-3">
            {HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-3 text-[13.5px] font-medium text-slate-100"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sky-300 ring-1 ring-white/15">
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs font-medium text-slate-300/80">
          FlexBox Studio · Sistem Absensi Pertemuan Internal
        </p>
      </section>

      <main className="flex items-center px-6 py-12 lg:px-14">
        <div className="mx-auto w-full max-w-[400px]">
          <BrandLogo size="lg" className="mb-9" />
          {children}
        </div>
      </main>
    </div>
  );
}
