import { describe, expect, it, vi } from "vitest";
import {
  PDF_PAGE_ID1,
  buildSvgCard,
  exportCanvasAsBlob,
  exportCard,
  getCanvasDimensions,
  idCardFileName,
  revokeExportUrl,
  streakCardFileName,
  svgFromDataUrl,
  validateExportOptions,
} from "@/lib/card/export";
import {
  createObjectUrl,
  getMimeType,
  revokeObjectUrl,
  sanitizeFilename,
} from "@/lib/card/utils";
import { validateCanvasDimensions } from "@/lib/card/canvas";
import type { ExportFormat } from "@/lib/card/types";

/** Minimal fake canvas so the export pipeline runs without a DOM. */
function fakeCanvas(width = 400, height = 240): HTMLCanvasElement {
  const jpegDataUrl = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD";
  const pngDataUrl =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  return {
    width,
    height,
    style: { width: `${width}px`, height: `${height}px` },
    getContext: () => null,
    toBlob(cb: BlobCallback, mime: string) {
      cb(new Blob([new Uint8Array([1, 2, 3, 4])], { type: mime }));
    },
    toDataURL(mime: string) {
      return mime === "image/jpeg" ? jpegDataUrl : pngDataUrl;
    },
  } as unknown as HTMLCanvasElement;
}

function bytesOf(blob: Blob): Promise<Uint8Array> {
  return blob.arrayBuffer().then((buf) => new Uint8Array(buf));
}

describe("sanitizeFilename", () => {
  it("mengganti karakter path dan spasi", () => {
    expect(sanitizeFilename("Nara Putri / FB-001")).toBe(
      "nara-putri-fb-001"
    );
  });

  it("membuang ../ dan karakter berbahaya", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("etc-passwd");
  });

  it("tidak pernah mengembalikan string kosong", () => {
    expect(sanitizeFilename("///")).toBe("kartu");
  });
});

describe("getMimeType", () => {
  it("mengembalikan MIME yang benar untuk setiap format", () => {
    expect(getMimeType("png")).toBe("image/png");
    expect(getMimeType("jpeg")).toBe("image/jpeg");
    expect(getMimeType("webp")).toBe("image/webp");
    expect(getMimeType("svg")).toBe("image/svg+xml");
    expect(getMimeType("pdf")).toBe("application/pdf");
  });
});

describe("validateCanvasDimensions", () => {
  it("menerima dimensi wajar", () => {
    expect(validateCanvasDimensions(1012, 638).valid).toBe(true);
  });

  it("menolak dimensi nol, negatif, terlalu kecil, dan terlalu besar", () => {
    expect(validateCanvasDimensions(0, 100).valid).toBe(false);
    expect(validateCanvasDimensions(-10, 100).valid).toBe(false);
    expect(validateCanvasDimensions(5, 5).valid).toBe(false);
    expect(validateCanvasDimensions(20000, 20000).valid).toBe(false);
  });

  it("menolak NaN", () => {
    expect(validateCanvasDimensions(Number.NaN, 100).valid).toBe(false);
  });
});

describe("validateExportOptions", () => {
  it("menerima format yang didukung", () => {
    expect(validateExportOptions({ format: "png", filename: "a" }).valid).toBe(
      true
    );
  });

  it("menolak format tidak didukung", () => {
    const res = validateExportOptions({
      format: "gif" as ExportFormat,
      filename: "a",
    });
    expect(res.valid).toBe(false);
    expect(res.error).toContain("tidak didukung");
  });

  it("menolak nama file kosong", () => {
    expect(validateExportOptions({ format: "png", filename: "  " }).valid).toBe(
      false
    );
  });
});

describe("svgFromDataUrl", () => {
  it("menghasilkan SVG valid dengan dimensi dan gambar tersemat", () => {
    const svg = svgFromDataUrl("data:image/png;base64,AAAA", 1012, 638);
    expect(svg).toContain('width="1012"');
    expect(svg).toContain('height="638"');
    expect(svg).toContain("data:image/png;base64,AAAA");
    expect(svg.startsWith("<svg")).toBe(true);
  });

  it("menolak sumber yang bukan data URL gambar", () => {
    expect(() => svgFromDataUrl("https://evil.test/x.svg", 10, 10)).toThrow();
  });

  it("meloloskan karakter XML pada data URL", () => {
    const svg = svgFromDataUrl('data:image/png;base64,AAA"onload="x', 10, 10);
    expect(svg).not.toContain('onload="x"');
  });
});

describe("buildSvgCard", () => {
  it("menghasilkan vector text, bukan hanya gambar raster", () => {
    const svg = buildSvgCard(100, 50, [
      { type: "rect", x: 0, y: 0, width: 100, height: 50, fill: "#183a71" },
      {
        type: "text",
        x: 10,
        y: 30,
        text: "Nara <Putri>",
        fontSize: 14,
        fill: "#fff",
      },
    ]);
    expect(svg).toContain("<text");
    expect(svg).toContain("Nara &lt;Putri&gt;");
    expect(svg).not.toContain("<script");
  });

  it("tidak menyisipkan resource eksternal atau skrip", () => {
    const svg = buildSvgCard(10, 10, [
      { type: "text", x: 0, y: 0, text: "<script>alert(1)</script>" },
    ]);
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
  });
});

describe("object URL lifecycle", () => {
  it("membuat dan mencabut object URL tanpa error", () => {
    const url = createObjectUrl(new Blob(["x"]));
    if (url) {
      expect(typeof url).toBe("string");
      expect(() => revokeObjectUrl(url)).not.toThrow();
    }
    expect(() => revokeObjectUrl("")).not.toThrow();
  });
});

describe("exportCanvasAsBlob", () => {
  const formats: ExportFormat[] = ["png", "jpeg", "webp", "svg", "pdf"];

  it.each(formats)("menghasilkan blob non-kosong untuk %s", async (format) => {
    const result = await exportCanvasAsBlob(fakeCanvas(), format);
    expect(result.blob.size).toBeGreaterThan(0);
    expect(result.mimeType).toBe(getMimeType(format));
    revokeExportUrl(result);
  });

  it("PDF diawali header %PDF dan diakhiri %%EOF", async () => {
    const { blob } = await exportCanvasAsBlob(fakeCanvas(), "pdf", {
      pdfPageSize: PDF_PAGE_ID1,
    });
    const bytes = await bytesOf(blob);
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/MediaBox [0 0 242.65 153.01]");
  });

  it("SVG berisi elemen image dengan data URL tersemat", async () => {
    const { blob } = await exportCanvasAsBlob(fakeCanvas(), "svg");
    const text = await blob.text();
    expect(text.startsWith("<svg")).toBe(true);
    expect(text).toContain("<image");
    expect(text).toContain("data:image/png");
  });

  it("menolak format yang tidak dikenal", async () => {
    await expect(
      exportCanvasAsBlob(fakeCanvas(), "gif" as ExportFormat)
    ).rejects.toThrow();
  });
});

describe("exportCard", () => {
  it("validasi opsi gagal sebelum export", async () => {
    await expect(
      exportCard(fakeCanvas(), { format: "png", filename: "" })
    ).rejects.toThrow(/Nama file/);
  });

  it("melaporkan progress selesai", async () => {
    const onProgress = vi.fn();
    const result = await exportCard(fakeCanvas(), {
      format: "png",
      filename: "kartu",
      onProgress,
    });
    expect(onProgress).toHaveBeenCalled();
    expect(onProgress.mock.calls.at(-1)?.[0].percentage).toBe(100);
    revokeExportUrl(result);
  });
});

describe("getCanvasDimensions", () => {
  it("mengembalikan dimensi CSS dari backing store", () => {
    const canvas = fakeCanvas(1012, 638);
    expect(getCanvasDimensions(canvas, 2)).toEqual({
      width: 506,
      height: 319,
      pixelRatio: 2,
    });
  });
});

describe("filename builders", () => {
  it("nama berkas kartu anggota aman", () => {
    expect(idCardFileName("Nara Putri / FB-001", "png")).toBe(
      "kartu-anggota-nara-putri-fb-001.png"
    );
  });

  it("nama berkas kartu streak aman", () => {
    expect(streakCardFileName("../../Nara", "svg")).toBe(
      "streak-flexmeet-nara.svg"
    );
  });
});
