import { BrandLogo } from "@/components/ui/BrandLogo";

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-white lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[#193cc1] p-14 text-white lg:flex lg:flex-col lg:justify-between">
        <h2 className="text-5xl font-semibold tracking-tight">FlexMeet</h2>
        <svg aria-hidden viewBox="0 0 620 540" className="mx-auto w-full max-w-[680px]">
          <defs>
            <pattern id="isometric" width="128" height="74" patternUnits="userSpaceOnUse">
              <path d="M0 0 128 74M0 74 128 0" fill="none" stroke="white" strokeOpacity=".17" />
            </pattern>
            <g id="layer" strokeLinejoin="round">
              <path d="M64 222 320 74 576 222 320 370Z" fill="currentColor"/>
              <path d="M64 222v32l256 148v-32Z" fill="#85abff"/>
              <path d="M576 222v32L320 402v-32Z" fill="#5889fb"/>
            </g>
          </defs>
          <rect width="620" height="540" fill="url(#isometric)"/>
          <use href="#layer" y="94" color="#658bff"/>
          <use href="#layer" y="22" color="#b4cfff"/>
          <use href="#layer" y="-50" color="#fff"/>
          <path d="m218 160 72 63 145-100" fill="none" stroke="#214add" strokeWidth="32" />
          <path d="M99 157 51 185v50M541 157l48 28v50M267 356l53 31 53-31M267 40l53-31 53 31" fill="none" stroke="#a1f4dd" strokeWidth="7"/>
        </svg>
        <p className="text-lg font-medium">Absensi pertemuan FlexBox</p>
      </section>
      <section className="my-auto px-6 py-10">
        <div className="mx-auto w-full max-w-[386px]">
          <BrandLogo size="lg" className="mb-9" />
          {children}
        </div>
      </section>
    </main>
  );
}
