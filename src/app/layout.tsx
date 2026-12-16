import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { FlexMeetProvider } from "@/context/FlexMeetContext";
import { brandMetadata } from "@/lib/brand";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = brandMetadata;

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
