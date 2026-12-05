import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { FlexMeetProvider } from "@/context/FlexMeetContext";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FlexBox Attendance — Absensi Internal FlexBox",
  description:
    "Sistem manajemen absensi pertemuan internal FlexBox dengan QR statis, token cadangan, pengajuan izin, dan streak kehadiran.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="min-h-screen bg-[#f3f6fc] font-sans text-[#162644] antialiased">
        <FlexMeetProvider>{children}</FlexMeetProvider>
      </body>
    </html>
  );
}
