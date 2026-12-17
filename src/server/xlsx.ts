import "server-only";

/**
 * Minimal, dependency-free XLSX writer.
 *
 * FlexMeet needs a small, auditable spreadsheet export and has no XLSX library
 * installed, so this writes the OOXML parts by hand into a STORE (uncompressed)
 * ZIP container. LibreOffice Calc and Microsoft Excel both open it.
 *
 * ponytail: store-only ZIP (no deflate) and three fixed cell styles keep this to
 * one file; swap in a real library (exceljs/xlsx) if compression, charts,
 * formulas or rich formatting are ever needed.
 */

export interface SheetColumn {
  header: string;
  /** Excel column width in characters. */
  width?: number;
}

export type CellValue = string | number | boolean | Date | null | undefined;

export interface SheetSpec {
  name: string;
  /** Optional bold title row above the header row. */
  title?: string;
  columns: SheetColumn[];
  rows: CellValue[][];
  freezeHeader?: boolean;
  autoFilter?: boolean;
  /** 0-based column indices rendered with `0.00%` (values are fractions). */
  percentColumns?: number[];
  /** 0-based column indices rendered as `yyyy-mm-dd hh:mm` (values are Dates). */
  dateColumns?: number[];
}

const STYLE_DEFAULT = 0;
const STYLE_HEADER = 1;
const STYLE_DATE = 2;
const STYLE_PERCENT = 3;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Excel 1900 date system serial number (day 1 = 1900-01-01, offset for the
 * well-known 1900 leap-year bug that treats 1900-02-29 as day 60). */
export function excelSerialDate(date: Date): number {
  const epoch = Date.UTC(1899, 11, 30);
  return (date.getTime() - epoch) / 86_400_000;
}

function columnName(index: number): string {
  let name = "";
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function cellXml(ref: string, value: CellValue, style: number): string {
  if (value === null || value === undefined) {
    return `<c r="${ref}" s="${style}"/>`;
  }
  if (value instanceof Date) {
    return `<c r="${ref}" s="${STYLE_DATE}"><v>${excelSerialDate(value)}</v></c>`;
  }
  if (typeof value === "boolean") {
    return `<c r="${ref}" s="${style}" t="b"><v>${value ? 1 : 0}</v></c>`;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return `<c r="${ref}" s="${style}"/>`;
    return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  }
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
    value
  )}</t></is></c>`;
}

function sheetXml(sheet: SheetSpec): string {
  const percent = new Set(sheet.percentColumns ?? []);
  const date = new Set(sheet.dateColumns ?? []);
  const headerRowNumber = sheet.title ? 2 : 1;
  const firstDataRow = headerRowNumber + 1;

  const cols =
    sheet.columns.length > 0
      ? `<cols>${sheet.columns
          .map(
            (column, index) =>
              `<col min="${index + 1}" max="${index + 1}" width="${
                column.width ?? 18
              }" customWidth="1"/>`
          )
          .join("")}</cols>`
      : "";

  const titleRow = sheet.title
    ? `<row r="1"><c r="A1" s="${STYLE_HEADER}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
        sheet.title
      )}</t></is></c></row>`
    : "";

  const headerRow = `<row r="${headerRowNumber}">${sheet.columns
    .map((column, index) =>
      cellXml(
        `${columnName(index)}${headerRowNumber}`,
        column.header,
        STYLE_HEADER
      )
    )
    .join("")}</row>`;

  const bodyRows = sheet.rows
    .map((row, rowIndex) => {
      const r = firstDataRow + rowIndex;
      const cells = sheet.columns
        .map((_, colIndex) => {
          const style = percent.has(colIndex)
            ? STYLE_PERCENT
            : date.has(colIndex)
              ? STYLE_DATE
              : STYLE_DEFAULT;
          return cellXml(
            `${columnName(colIndex)}${r}`,
            row[colIndex] ?? null,
            style
          );
        })
        .join("");
      return `<row r="${r}">${cells}</row>`;
    })
    .join("");

  const lastCol = columnName(Math.max(sheet.columns.length - 1, 0));
  const lastRow = firstDataRow + sheet.rows.length - 1;
  const freeze =
    sheet.freezeHeader
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRowNumber}" topLeftCell="A${firstDataRow}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : "";
  const autoFilter = sheet.autoFilter
    ? `<autoFilter ref="A${headerRowNumber}:${lastCol}${lastRow}"/>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${freeze}${cols}<sheetData>${titleRow}${headerRow}${bodyRows}</sheetData>${autoFilter}</worksheet>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd hh:mm"/><numFmt numFmtId="165" formatCode="0.00%"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EFF9"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function workbookXml(sheets: SheetSpec[]): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
    .map(
      (sheet, index) =>
        `<sheet name="${escapeXml(safeSheetName(sheet.name))}" sheetId="${
          index + 1
        }" r:id="rId${index + 1}"/>`
    )
    .join("")}</sheets></workbook>`;
}

/** Excel forbids `[]:*?/\\` and a 31-char ceiling in sheet names. */
function safeSheetName(name: string): string {
  return name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31) || "Sheet";
}

function workbookRels(sheets: SheetSpec[]): string {
  const sheetRels = sheets
    .map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${
          index + 1
        }.xml"/>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheetRels}<Relationship Id="rId${
    sheets.length + 1
  }" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
}

const CONTENT_TYPES = (sheets: SheetSpec[]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets
  .map(
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${
        index + 1
      }.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  )
  .join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function zip(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  const writeU16 = (view: DataView, pos: number, value: number) =>
    view.setUint16(pos, value, true);
  const writeU32 = (view: DataView, pos: number, value: number) =>
    view.setUint32(pos, value >>> 0, true);

  for (const entry of entries) {
    const entryOffset = offset;
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    writeU32(lv, 0, 0x04034b50);
    writeU16(lv, 4, 20);
    writeU16(lv, 6, 0x0800); // UTF-8 file names
    writeU16(lv, 8, 0); // store
    writeU16(lv, 10, 0); // time
    writeU16(lv, 12, 0); // date
    writeU32(lv, 14, crc);
    writeU32(lv, 18, size);
    writeU32(lv, 22, size);
    writeU16(lv, 26, nameBytes.length);
    writeU16(lv, 28, 0);
    local.set(nameBytes, 30);

    chunks.push(local, entry.data);
    offset += local.length + size;

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    writeU32(cv, 0, 0x02014b50);
    writeU16(cv, 4, 20);
    writeU16(cv, 6, 20);
    writeU16(cv, 8, 0x0800);
    writeU16(cv, 10, 0);
    writeU16(cv, 12, 0);
    writeU16(cv, 14, 0);
    writeU32(cv, 16, crc);
    writeU32(cv, 20, size);
    writeU32(cv, 24, size);
    writeU16(cv, 28, nameBytes.length);
    writeU16(cv, 30, 0);
    writeU16(cv, 32, 0);
    writeU16(cv, 34, 0);
    writeU16(cv, 36, 0);
    writeU32(cv, 38, 0);
    writeU32(cv, 42, entryOffset);
    cd.set(nameBytes, 46);
    central.push(cd);
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  writeU32(ev, 0, 0x06054b50);
  writeU16(ev, 4, 0);
  writeU16(ev, 6, 0);
  writeU16(ev, 8, entries.length);
  writeU16(ev, 10, entries.length);
  writeU32(ev, 12, centralSize);
  writeU32(ev, 16, offset);
  writeU16(ev, 20, 0);

  const total =
    chunks.reduce((sum, part) => sum + part.length, 0) +
    centralSize +
    end.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of chunks) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of central) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(end, cursor);
  return out;
}

/** Build an `.xlsx` workbook from plain sheet specs. */
export function buildXlsx(sheets: SheetSpec[]): Uint8Array {
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [
    { name: "[Content_Types].xml", data: encoder.encode(CONTENT_TYPES(sheets)) },
    { name: "_rels/.rels", data: encoder.encode(ROOT_RELS) },
    { name: "xl/workbook.xml", data: encoder.encode(workbookXml(sheets)) },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: encoder.encode(workbookRels(sheets)),
    },
    { name: "xl/styles.xml", data: encoder.encode(STYLES_XML) },
  ];
  sheets.forEach((sheet, index) => {
    entries.push({
      name: `xl/worksheets/sheet${index + 1}.xml`,
      data: encoder.encode(sheetXml(sheet)),
    });
  });
  return zip(entries);
}
