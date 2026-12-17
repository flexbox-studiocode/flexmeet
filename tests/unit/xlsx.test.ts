import { describe, it, expect } from "vitest";
import { buildXlsx, excelSerialDate } from "@/server/xlsx";

/** Read a STORE-only ZIP produced by the writer (local file headers + CD). */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const files = new Map<string, string>();
  let offset = 0;
  while (offset + 4 <= bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const size = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = decoder.decode(
      bytes.subarray(offset + 30, offset + 30 + nameLen)
    );
    const start = offset + 30 + nameLen + extraLen;
    files.set(name, decoder.decode(bytes.subarray(start, start + size)));
    offset = start + size;
  }
  return files;
}

describe("buildXlsx", () => {
  const sheets = [
    {
      name: "Ringkasan Anggota",
      columns: [
        { header: "Nama", width: 24 },
        { header: "Hadir", width: 8 },
        { header: "Persentase", width: 12 },
      ],
      rows: [
        ["Rainer", 3, 0.75],
        ["Kiandra & Co", 2, 0.5],
      ],
      freezeHeader: true,
      autoFilter: true,
      percentColumns: [2],
    },
    {
      name: "Detail Kehadiran",
      columns: [{ header: "Nama" }, { header: "Waktu" }],
      rows: [["Rainer", new Date("2026-01-02T03:04:00.000Z")]],
      dateColumns: [1],
    },
    {
      name: "Statistik Pertemuan",
      columns: [{ header: "Pertemuan" }],
      rows: [["Rapat Umum"]],
    },
  ];

  it("starts with the ZIP local-header signature", () => {
    const out = buildXlsx(sheets);
    expect(out[0]).toBe(0x50);
    expect(out[1]).toBe(0x4b);
  });

  it("contains every required OOXML part and sheet", () => {
    const files = unzip(buildXlsx(sheets));
    expect([...files.keys()]).toEqual(
      expect.arrayContaining([
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/workbook.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/worksheets/sheet1.xml",
        "xl/worksheets/sheet2.xml",
        "xl/worksheets/sheet3.xml",
      ])
    );
  });

  it("keeps sheet names, headers and cell text", () => {
    const files = unzip(buildXlsx(sheets));
    const workbook = files.get("xl/workbook.xml")!;
    expect(workbook).toContain('name="Ringkasan Anggota"');
    expect(workbook).toContain('name="Detail Kehadiran"');
    expect(workbook).toContain('name="Statistik Pertemuan"');

    const sheet1 = files.get("xl/worksheets/sheet1.xml")!;
    expect(sheet1).toContain(">Nama<");
    expect(sheet1).toContain(">Persentase<");
    expect(sheet1).toContain(">Kiandra &amp; Co<");
    // fraction stays numeric so the percent format applies
    expect(sheet1).toMatch(/<c r="C2" s="3"><v>0\.75<\/v><\/c>/);
    expect(sheet1).toContain('state="frozen"');
    expect(sheet1).toContain("<autoFilter");
  });

  it("writes dates as Excel serial numbers with the date style", () => {
    const files = unzip(buildXlsx(sheets));
    const sheet2 = files.get("xl/worksheets/sheet2.xml")!;
    expect(sheet2).toMatch(/<c r="B2" s="2"><v>\d+(\.\d+)?<\/v><\/c>/);
    expect(excelSerialDate(new Date("2026-01-02T00:00:00.000Z"))).toBeCloseTo(
      46024,
      0
    );
  });

  it("sanitizes illegal sheet name characters", () => {
    const files = unzip(
      buildXlsx([{ name: "A/B:C*D", columns: [{ header: "x" }], rows: [] }])
    );
    expect(files.get("xl/workbook.xml")).toContain('name="A B C D"');
  });

  it("writes accurate local header offsets in the ZIP Central Directory", () => {
    const bytes = buildXlsx(sheets);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder();

    // Locate End of Central Directory record at the end of the archive.
    const eocdOffset = bytes.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    const entryCount = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    expect(entryCount).toBeGreaterThanOrEqual(8);

    let cursor = cdOffset;
    const seenOffsets = new Set<number>();
    for (let i = 0; i < entryCount; i++) {
      expect(view.getUint32(cursor, true)).toBe(0x02014b50);
      const nameLen = view.getUint16(cursor + 28, true);
      const localOffset = view.getUint32(cursor + 42, true);
      const cdName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));

      // Every Central Directory offset must point to a distinct Local File Header
      // whose filename matches the Central Directory entry.
      expect(seenOffsets.has(localOffset)).toBe(false);
      seenOffsets.add(localOffset);
      expect(view.getUint32(localOffset, true)).toBe(0x04034b50);
      const localNameLen = view.getUint16(localOffset + 26, true);
      const localName = decoder.decode(
        bytes.subarray(localOffset + 30, localOffset + 30 + localNameLen)
      );
      expect(localName).toBe(cdName);

      cursor += 46 + nameLen;
    }
  });
});
