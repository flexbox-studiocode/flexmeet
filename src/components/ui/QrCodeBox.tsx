"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

interface QrCodeBoxProps {
  value: string;
  size?: number;
}

/**
 * Generates a real scannable SVG QR code styled in FlexBox's deep navy (#162644)
 * matching Figma screen "Kontrol absensi · Aktif" (1:1402).
 */
export function QrCodeBox({ value, size = 196 }: QrCodeBoxProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: "svg",
      margin: 1,
      width: size,
      color: {
        dark: "#162644",
        light: "#ffffff",
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        // keep empty on error
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div
      className="mx-auto flex items-center justify-center rounded-[10px] border border-[#d8e2f2] bg-white p-3"
      style={{ width: size + 24, height: size + 24 }}
      aria-label="Kode QR Absensi"
    >
      {svgMarkup ? (
        <div
          className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : (
        <div className="h-full w-full animate-pulse rounded bg-[#e8eff9]" />
      )}
    </div>
  );
}
