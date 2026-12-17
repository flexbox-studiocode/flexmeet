import { describe, expect, it } from "vitest";
import { buildQrPdf } from "@/lib/qr/export";

/**
 * Synthetic JPEG: SOI + SOF0 (width/height) + EOI. Enough for the PDF builder's
 * dimension parser; no real image data is needed.
 */
function fakeJpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x11,
    0x00,
    0x02,
    0x11,
    0x00,
    0x03,
    0x11,
    0x00,
    0xff,
    0xd9,
  ]);
}

const decoder = new TextDecoder("latin1");

describe("buildQrPdf", () => {
  it("produces a valid single-page PDF with an embedded JPEG", () => {
    const pdf = buildQrPdf(fakeJpeg(1200, 1200), {
      title: "Sync Tim (Review)",
      schedule: "Selasa, 15 Des 2026 · 09.00–10.00 WIB",
      validity: "QR berlaku sampai 09.20 WIB",
    });
    const text = decoder.decode(pdf);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Filter /DCTDecode");
    expect(text).toContain("/Width 1200");
    expect(text).toContain("/Height 1200");
    // Parentheses in the title are escaped in the PDF string.
    expect(text).toContain("Sync Tim \\(Review\\)");
    expect(text).toContain("Selasa, 15 Des 2026 - 09.00-10.00 WIB");
    expect(text).not.toContain("\u0013");
    expect(text).toContain("09.20 WIB");
    // The QR secret must never be printed as text — only the image is embedded.
    expect(text).not.toContain("FLEXBOX-QR-");
  });

  it("parses non-square JPEG dimensions", () => {
    const pdf = buildQrPdf(fakeJpeg(800, 600), {
      title: "T",
      schedule: "S",
      validity: "V",
    });
    const text = decoder.decode(pdf);
    expect(text).toContain("/Width 800");
    expect(text).toContain("/Height 600");
  });
});
