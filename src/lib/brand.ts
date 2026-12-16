import type { Metadata } from "next";

/**
 * Single source of truth for FlexBox brand metadata.
 *
 * Only the two official assets under `public/images` are referenced, so the
 * favicon, tab title, apple touch icon and Open Graph card stay in sync with
 * the header/sidebar branding instead of drifting into a second logo.
 */
export const BRAND_NAME = "FlexBox";
export const BRAND_LOGO_MARK = "/images/flexbox-logo-mark.png";
export const BRAND_WORDMARK = "/images/flexbox-wordmark.png";
export const BRAND_TITLE = "FlexBox Attendance — Absensi Internal FlexBox";
export const BRAND_DESCRIPTION =
  "Sistem manajemen absensi pertemuan internal FlexBox dengan QR statis, token cadangan, pengajuan izin, dan streak kehadiran.";

export const brandMetadata: Metadata = {
  title: BRAND_TITLE,
  description: BRAND_DESCRIPTION,
  applicationName: BRAND_NAME,
  icons: {
    icon: [{ url: BRAND_LOGO_MARK, type: "image/png" }],
    shortcut: BRAND_LOGO_MARK,
    apple: [{ url: BRAND_LOGO_MARK, sizes: "180x180" }],
  },
  openGraph: {
    title: BRAND_TITLE,
    description: BRAND_DESCRIPTION,
    siteName: BRAND_NAME,
    type: "website",
    images: [{ url: BRAND_WORDMARK, width: 796, height: 164, alt: BRAND_NAME }],
  },
  twitter: {
    card: "summary",
    title: BRAND_TITLE,
    description: BRAND_DESCRIPTION,
    images: [BRAND_WORDMARK],
  },
};
