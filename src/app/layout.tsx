import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import { FlexMeetProvider } from "@/context/FlexMeetContext";
import { brandMetadata } from "@/lib/brand";

export const metadata: Metadata = brandMetadata;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-fb-bg font-sans text-fb-ink antialiased">
        <FlexMeetProvider>{children}</FlexMeetProvider>
      </body>
    </html>
  );
}
