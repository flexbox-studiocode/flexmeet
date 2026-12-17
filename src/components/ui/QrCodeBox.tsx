"use client";

import { useMemo } from "react";
import QRCode from "qrcode";

interface QrCodeBoxProps {
  value: string;
  size?: number;
}

export function QrCodeBox({ value, size = 196 }: QrCodeBoxProps) {
  // A new credential replaces the old matrix in the same render. Four white
  // modules around the symbol keep the finder patterns distinct on projectors.
  const matrix = useMemo(() => {
    try {
      const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
      let path = "";
      for (let row = 0; row < modules.size; row++) {
        for (let col = 0; col < modules.size; col++) {
          if (modules.get(row, col)) path += `M${col + 4} ${row + 4}h1v1h-1z`;
        }
      }
      return { path, side: modules.size + 8 };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return <p role="alert">QR gagal dibuat. Perbarui QR atau gunakan token.</p>;

  return (
    <div
      className="mx-auto aspect-square max-w-full overflow-hidden rounded-xl border border-fb-border bg-white"
      style={{ width: size + 24 }}
      role="img"
      aria-label="Kode QR Absensi"
    >
      <svg className="block h-full w-full" viewBox={`0 0 ${matrix.side} ${matrix.side}`} shapeRendering="crispEdges" aria-hidden>
        <rect width={matrix.side} height={matrix.side} fill="#fff" />
        <path d={matrix.path} fill="#0c1528" />
      </svg>
    </div>
  );
}
