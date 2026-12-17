import { ScanLine } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-dvh w-full bg-white lg:grid-cols-2 lg:p-4">
      <section className="auth-art relative hidden flex-col justify-between overflow-hidden rounded-3xl p-12 text-white lg:flex xl:p-16">
        <div className="flex items-center gap-3 text-2xl font-extrabold tracking-tight">
          <ScanLine className="size-8 text-fb-blue-light" /> FlexMeet
        </div>
        <div className="max-w-lg">
          <p className="text-sm font-semibold text-fb-blue-light">Absensi tim FlexBox</p>
          <h2 className="mt-4 text-5xl font-bold leading-[1.15] tracking-[-0.045em] xl:text-6xl">
            Satu kali pindai,<br />hadir tercatat.
          </h2>
          <p className="mt-6 max-w-sm leading-7 text-slate-200">
            Pindai kode QR atau masukkan token dari admin. Riwayat kehadiran dan izin bisa kamu cek di sini.
          </p>
        </div>
        <span className="text-sm text-slate-300">FlexBox Studio</span>
      </section>
      <main className="flex items-center px-6 py-12 lg:px-14">
        <div className="mx-auto w-full max-w-[400px]">
          <BrandLogo size="lg" className="mb-10" />
          {children}
        </div>
      </main>
    </div>
  );
}
