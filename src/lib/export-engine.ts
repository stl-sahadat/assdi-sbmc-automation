import * as XLSX from 'xlsx';
import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

export type ExportFormat = 'xlsx' | 'csv' | 'pdf' | 'docx';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildExportFontFaces(fontsDir: string): string {
  const solaimanReg = `file://${path.join(fontsDir, 'SolaimanLipi-Regular.ttf')}`;
  const solaimanBold = `file://${path.join(fontsDir, 'SolaimanLipi-Bold.ttf')}`;
  const jakartaSans = `file://${path.join(fontsDir, 'PlusJakartaSans-Variable.ttf')}`;
  return `
  @font-face { font-family: 'SolaimanLipi'; src: url('${solaimanReg}') format('truetype'); font-weight: 400; font-style: normal; }
  @font-face { font-family: 'SolaimanLipi'; src: url('${solaimanBold}') format('truetype'); font-weight: 700; font-style: normal; }
  @font-face { font-family: 'Plus Jakarta Sans'; src: url('${jakartaSans}') format('truetype'); font-weight: 400 800; font-style: normal; }`;
}

function buildBrandedHtmlReport(params: {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: string[][];
  fontsDir: string;
  landscape: boolean;
}): string {
  const { title, subtitle, columns, rows, fontsDir, landscape } = params;
  const fontFaces = buildExportFontFaces(fontsDir);
  const generatedAt = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' });

  const thCells = columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('');
  const bodyRows =
    rows.length > 0
      ? rows
          .map(
            (r) =>
              `<tr>${r.map((cell) => `<td>${escapeHtml(cell || '—')}</td>`).join('')}</tr>`
          )
          .join('')
      : `<tr><td colspan="${Math.max(1, columns.length)}" style="text-align:center;color:#64748b;padding:18px;">No records available</td></tr>`;

  return `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<style>${fontFaces}
  @page {
    size: A4 ${landscape ? 'landscape' : 'portrait'};
    margin: 12mm;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'SolaimanLipi', 'Plus Jakarta Sans', sans-serif;
    color: #0f172a;
    background: #ffffff;
    font-size: 11px;
    line-height: 1.45;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .header {
    background: linear-gradient(135deg, #06381F 0%, #0B4D2C 60%, #12633D 100%);
    color: #ffffff;
    padding: 16px 20px;
    border-radius: 14px;
    margin-bottom: 14px;
  }
  .brand {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.4px;
    color: #bbf7d0;
    text-transform: uppercase;
    margin-bottom: 4px;
  }
  .title {
    font-size: 17px;
    font-weight: 700;
    margin: 0;
  }
  .meta {
    margin-top: 6px;
    font-size: 10px;
    color: #dcfce7;
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #cdeed8;
    border-radius: 10px;
    overflow: hidden;
  }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th {
    background: #0B4D2C;
    color: #ffffff;
    font-weight: 700;
    text-align: left;
    padding: 8px 10px;
    font-size: 10.5px;
    border-right: 1px solid rgba(255,255,255,0.16);
  }
  th:last-child { border-right: none; }
  td {
    padding: 7px 10px;
    font-size: 10.5px;
    border-top: 1px solid #e2e8f0;
    border-right: 1px solid #eef2f7;
    vertical-align: top;
    word-break: break-word;
  }
  td:last-child { border-right: none; }
  tbody tr:nth-child(even) td {
    background: #f4faf6;
  }
  .footer {
    margin-top: 14px;
    font-size: 9.5px;
    color: #64748b;
    display: flex;
    justify-content: space-between;
    border-top: 1px solid #e2e8f0;
    padding-top: 8px;
  }
</style>
</head>
<body>
  <div class="header">
    <div class="brand">As-Sunnah Skill Development Institute • SBMC Automation System</div>
    <h1 class="title">${escapeHtml(title)}</h1>
    <div class="meta">
      <span>${subtitle ? escapeHtml(subtitle) : 'Kazi Bari Campus, North Badda, Dhaka'}</span>
      <span>Total Records: ${rows.length} • Generated: ${escapeHtml(generatedAt)}</span>
    </div>
  </div>
  <table>
    <thead><tr>${thCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="footer">
    <span>As-Sunnah Skill Development Institute (ASSDI)</span>
    <span>SBMC Portal Export</span>
  </div>
</body>
</html>`;
}

async function findChromeExecutable(): Promise<string | null> {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    try {
      await fs.access(p);
      return p;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

async function runChromeHeadless(args: string[], timeout: number): Promise<void> {
  const cp = await import('child_process');
  await new Promise<void>((resolve, reject) => {
    cp.execFile(args[0], args.slice(1), { timeout }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

async function renderHtmlToPdfViaChrome(html: string): Promise<Buffer | null> {
  const chromeExe = await findChromeExecutable();
  if (!chromeExe) return null;

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'assdi-pdf-'));
  const htmlPath = path.join(tmpDir, 'report.html');
  const pdfPath = path.join(tmpDir, 'report.pdf');

  try {
    await fs.writeFile(htmlPath, html, 'utf-8');
    await runChromeHeadless(
      [
        chromeExe,
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--allow-file-access-from-files',
        '--no-pdf-header-footer',
        `--print-to-pdf=${pdfPath}`,
        `file://${htmlPath}`,
      ],
      20000
    );

    const pdfBuf = await fs.readFile(pdfPath);
    return pdfBuf.length > 100 ? pdfBuf : null;
  } catch {
    return null;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function renderPdfViaChrome(params: {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: string[][];
}): Promise<Buffer | null> {
  const fontsDir = path.join(process.cwd(), 'public', 'fonts');
  const html = buildBrandedHtmlReport({
    ...params,
    fontsDir,
    landscape: params.columns.length > 6,
  });
  return renderHtmlToPdfViaChrome(html);
}

export async function generateExportBuffer(params: {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: (string | number | boolean | null | undefined)[][];
  format: ExportFormat;
}): Promise<{ buffer: Buffer; mimeType: string; extension: string }> {
  const { title, subtitle, columns, rows, format } = params;
  const safeRows = rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c))));

  if (format === 'csv') {
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const lines = [columns.map(escapeCsv).join(','), ...safeRows.map((r) => r.map(escapeCsv).join(','))];
    return {
      buffer: Buffer.from('\uFEFF' + lines.join('\n'), 'utf-8'),
      mimeType: 'text/csv; charset=utf-8',
      extension: 'csv',
    };
  }

  if (format === 'xlsx') {
    const aoa = [columns, ...safeRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = columns.map((col, colIdx) => {
      const maxLen = Math.max(
        col.length,
        ...safeRows.map((row) => String(row[colIdx] || '').length)
      );
      return { wch: Math.min(48, Math.max(12, maxLen + 4)) };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ASSDI_SBMC_Data');
    const arr = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return {
      buffer: arr,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      extension: 'xlsx',
    };
  }

  if (format === 'docx') {
    const cellBorder = {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'CDEED8' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CDEED8' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'CDEED8' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'CDEED8' },
    };

    const headerRow = new TableRow({
      tableHeader: true,
      children: columns.map(
        (col) =>
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: '0B4D2C', color: 'auto' },
            margins: { top: 100, bottom: 100, left: 140, right: 140 },
            borders: cellBorder,
            width: { size: Math.floor(100 / Math.max(1, columns.length)), type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: col,
                    bold: true,
                    size: 20,
                    color: 'FFFFFF',
                    font: 'SolaimanLipi',
                  }),
                ],
              }),
            ],
          })
      ),
    });

    const dataRows = safeRows.map(
      (row, idx) =>
        new TableRow({
          children: row.map(
            (cell) =>
              new TableCell({
                shading:
                  idx % 2 === 1
                    ? { type: ShadingType.CLEAR, fill: 'F4FAF6', color: 'auto' }
                    : undefined,
                margins: { top: 80, bottom: 80, left: 140, right: 140 },
                borders: cellBorder,
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: cell || '—',
                        size: 19,
                        color: '1E293B',
                        font: 'SolaimanLipi',
                      }),
                    ],
                  }),
                ],
              })
          ),
        })
    );

    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: 'As-Sunnah Skill Development Institute — SBMC Automation System',
                  bold: true,
                  size: 20,
                  color: '0B4D2C',
                  font: 'SolaimanLipi',
                }),
              ],
              heading: HeadingLevel.HEADING_3,
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text: title,
                  bold: true,
                  size: 30,
                  color: '0F172A',
                  font: 'SolaimanLipi',
                }),
              ],
              heading: HeadingLevel.HEADING_1,
            }),
            ...(subtitle
              ? [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: subtitle,
                        size: 20,
                        color: '475569',
                        font: 'SolaimanLipi',
                      }),
                    ],
                  }),
                ]
              : []),
            new Paragraph({
              children: [
                new TextRun({
                  text: `Total Records: ${safeRows.length} | Generated: ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}`,
                  size: 18,
                  color: '64748B',
                }),
              ],
            }),
            new Paragraph({ text: '' }),
            new Table({
              rows: [headerRow, ...dataRows],
              width: { size: 100, type: WidthType.PERCENTAGE },
            }),
          ],
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);
    return {
      buffer,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      extension: 'docx',
    };
  }

  // PDF: Prefer headless Chrome HTML-to-PDF for crisp Bangla + English ligatures & tables
  const chromePdf = await renderPdfViaChrome({
    title,
    subtitle,
    columns,
    rows: safeRows,
  });
  if (chromePdf) {
    return {
      buffer: chromePdf,
      mimeType: 'application/pdf',
      extension: 'pdf',
    };
  }

  // Fallback to jsPDF + autoTable if Chrome binary is unavailable
  const pdf = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
  pdf.setFontSize(13);
  pdf.setTextColor(11, 77, 44);
  pdf.text('As-Sunnah Skill Development Institute — SBMC', 14, 15);
  pdf.setFontSize(11);
  pdf.setTextColor(30, 41, 59);
  pdf.text(title, 14, 23);
  if (subtitle) {
    pdf.setFontSize(9);
    pdf.setTextColor(100, 116, 139);
    pdf.text(subtitle, 14, 29);
  }

  autoTable(pdf, {
    startY: subtitle ? 34 : 28,
    head: [columns],
    body: safeRows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [11, 77, 44], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 250, 246] },
  });

  const arrayBuffer = pdf.output('arraybuffer');
  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType: 'application/pdf',
    extension: 'pdf',
  };
}

export interface VisualSeatSlot {
  seatCode: string;
  rollNumber?: string;
  studentName?: string;
  exists?: boolean;
}

export async function generateVisualSeatGridExportBuffer(params: {
  title: string;
  subtitle?: string;
  gridRows: Array<{ rowLabel: string; slots: VisualSeatSlot[] }>;
  format: ExportFormat;
  colsPerRow?: 4 | 6 | 8;
}): Promise<{ buffer: Buffer; mimeType: string; extension: string }> {
  const { title, subtitle, gridRows, format, colsPerRow = 8 } = params;

  const isFour = colsPerRow === 4;
  const isSix = colsPerRow === 6;
  const columns = isFour
    ? ['সারি', 'বাম ১', 'বাম ২', 'রাস্তা', 'ডান ১', 'ডান ২']
    : isSix
    ? ['সারি', 'বাম ১', 'বাম ২', 'রাস্তা', 'মাঝ ১', 'মাঝ ২', 'রাস্তা', 'ডান ১', 'ডান ২']
    : ['সারি', 'বাম ১', 'বাম ২', 'রাস্তা', 'মাঝ ১', 'মাঝ ২', 'মাঝ ৩', 'মাঝ ৪', 'রাস্তা', 'ডান ১', 'ডান ২'];

  const matrixRows = gridRows.map((row) => {
    const fmt = (s?: VisualSeatSlot) => {
      if (!s || s.exists === false) return '';
      return s.rollNumber ? `${s.seatCode}: ${s.rollNumber}` : `${s.seatCode}: খালি`;
    };
    if (isFour) {
      return [row.rowLabel, fmt(row.slots[0]), fmt(row.slots[1]), '|', fmt(row.slots[2]), fmt(row.slots[3])];
    }
    if (isSix) {
      return [
        row.rowLabel,
        fmt(row.slots[0]),
        fmt(row.slots[1]),
        '|',
        fmt(row.slots[2]),
        fmt(row.slots[3]),
        '|',
        fmt(row.slots[4]),
        fmt(row.slots[5]),
      ];
    }
    return [
      row.rowLabel,
      fmt(row.slots[0]),
      fmt(row.slots[1]),
      '|',
      fmt(row.slots[2]),
      fmt(row.slots[3]),
      fmt(row.slots[4]),
      fmt(row.slots[5]),
      '|',
      fmt(row.slots[6]),
      fmt(row.slots[7]),
    ];
  });

  if (format !== 'pdf') {
    return generateExportBuffer({
      title,
      subtitle,
      columns,
      rows: matrixRows,
      format,
    });
  }

  const fontsDir = path.join(process.cwd(), 'public', 'fonts');
  const fontFaces = buildExportFontFaces(fontsDir);
  const generatedAt = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' });

  const renderHtmlCell = (slot?: VisualSeatSlot) => {
    if (!slot || slot.exists === false) {
      return '<td class="empty-slot"></td>';
    }
    const roll = slot.rollNumber ? escapeHtml(slot.rollNumber) : '—';
    const sub = slot.studentName ? `<div class="sub">${escapeHtml(slot.studentName)}</div>` : '';
    const cls = slot.rollNumber ? 'seat occupied' : 'seat free';
    return `<td class="${cls}"><div class="code">${escapeHtml(slot.seatCode)}</div><div class="roll">${roll}</div>${sub}</td>`;
  };

  const rowsHtml = gridRows
    .map((r) =>
      isFour
        ? `<tr>
        <td class="row-lbl">${escapeHtml(r.rowLabel)}</td>
        ${renderHtmlCell(r.slots[0])}
        ${renderHtmlCell(r.slots[1])}
        <td class="aisle"></td>
        ${renderHtmlCell(r.slots[2])}
        ${renderHtmlCell(r.slots[3])}
      </tr>`
        : isSix
        ? `<tr>
        <td class="row-lbl">${escapeHtml(r.rowLabel)}</td>
        ${renderHtmlCell(r.slots[0])}
        ${renderHtmlCell(r.slots[1])}
        <td class="aisle"></td>
        ${renderHtmlCell(r.slots[2])}
        ${renderHtmlCell(r.slots[3])}
        <td class="aisle"></td>
        ${renderHtmlCell(r.slots[4])}
        ${renderHtmlCell(r.slots[5])}
      </tr>`
        : `<tr>
        <td class="row-lbl">${escapeHtml(r.rowLabel)}</td>
        ${renderHtmlCell(r.slots[0])}
        ${renderHtmlCell(r.slots[1])}
        <td class="aisle"></td>
        ${renderHtmlCell(r.slots[2])}
        ${renderHtmlCell(r.slots[3])}
        ${renderHtmlCell(r.slots[4])}
        ${renderHtmlCell(r.slots[5])}
        <td class="aisle"></td>
        ${renderHtmlCell(r.slots[6])}
        ${renderHtmlCell(r.slots[7])}
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<style>${fontFaces}
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: 'SolaimanLipi', 'Plus Jakarta Sans', sans-serif; margin: 0; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .hdr { background: linear-gradient(135deg, #06381F 0%, #0B4D2C 60%, #12633D 100%); color: #fff; padding: 12px 16px; border-radius: 10px; margin-bottom: 10px; }
  .hdr h1 { margin: 2px 0; font-size: 16px; }
  .hdr .subline { font-size: 10.5px; opacity: 0.9; display: flex; justify-content: space-between; }
  .frame { border: 2px solid #0B4D2C; border-radius: 12px; padding: 10px; background: #f8fcf9; }
  .board { text-align: center; font-size: 11px; font-weight: 700; color: #0B4D2C; border-bottom: 1.5px dashed #86efac; padding-bottom: 6px; margin-bottom: 8px; }
  table { width: 100%; border-collapse: separate; border-spacing: 5px; table-layout: fixed; }
  td.row-lbl { width: 28px; text-align: center; font-weight: 800; color: #0B4D2C; font-size: 11px; }
  td.aisle { width: 18px; border-left: 1.5px dashed #94a3b8; }
  td.empty-slot { height: 42px; }
  td.seat { border: 1.5px solid #0B4D2C; border-radius: 7px; text-align: center; padding: 4px 2px; height: 42px; vertical-align: middle; background: #fff; }
  td.seat.occupied { background: #ecfdf5; border-color: #0B4D2C; }
  td.seat.free { border-style: dashed; border-color: #6ee7b7; }
  .code { font-size: 8.5px; color: #64748b; font-weight: 700; }
  .roll { font-size: 12px; font-weight: 800; color: #06381F; font-family: 'Plus Jakarta Sans', monospace; }
  .sub { font-size: 8px; color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
</head>
<body>
  <div class="hdr">
    <div class="subline"><span>আস-সুন্নাহ স্কিল ডেভেলপমেন্ট ইনস্টিটিউট (ASSDI) • SBMC</span><span>তৈরি: ${escapeHtml(generatedAt)}</span></div>
    <h1>${escapeHtml(title)}</h1>
    <div class="subline"><span>${escapeHtml(subtitle || '২ | রাস্তা | ৪ | রাস্তা | ২ সিট বিন্যাস')}</span></div>
  </div>
  <div class="frame">
    <div class="board">সামনের দিক (বোর্ড ও শিক্ষক ডেস্ক)</div>
    <table><tbody>${rowsHtml}</tbody></table>
  </div>
</body>
</html>`;

  const chromePdf = await renderHtmlToPdfViaChrome(html);
  if (chromePdf) {
    return { buffer: chromePdf, mimeType: 'application/pdf', extension: 'pdf' };
  }

  return generateExportBuffer({ title, subtitle, columns, rows: matrixRows, format: 'pdf' });
}

export async function generateCompletionCertificatePdf(params: {
  studentName: string;
  studentIdNumber: string;
  batchName: string;
  courseTitle: string;
  level: string;
  attendancePct: number;
  passedExams: number;
  completedDate: string;
}): Promise<Buffer> {
  const fontsDir = path.join(process.cwd(), 'public', 'fonts');
  const fontFaces = buildExportFontFaces(fontsDir);

  const html = `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<style>${fontFaces}
  @page { size: A4 landscape; margin: 10mm; }
  body {
    margin: 0;
    font-family: 'SolaimanLipi', 'Plus Jakarta Sans', sans-serif;
    color: #062816;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .outer {
    border: 8px solid #0B4D2C;
    border-radius: 18px;
    padding: 10px;
    height: 186mm;
    box-sizing: border-box;
    background: linear-gradient(135deg, #f9fdfb 0%, #ffffff 50%, #f1faf5 100%);
  }
  .inner {
    border: 2px dashed #13884D;
    border-radius: 12px;
    height: 100%;
    padding: 26px 42px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    text-align: center;
  }
  .inst { font-size: 13px; font-weight: 700; color: #13884D; letter-spacing: 0.8px; text-transform: uppercase; }
  .cert-title { font-size: 32px; font-weight: 800; color: #0B4D2C; margin: 8px 0 4px; }
  .cert-sub { font-size: 14px; color: #334155; }
  .recipient { font-size: 28px; font-weight: 800; color: #06381F; border-bottom: 2px solid #0B4D2C; display: inline-block; padding: 4px 28px; margin: 10px 0; }
  .meta { font-size: 14px; color: #1e293b; line-height: 1.7; max-width: 760px; margin: 0 auto; }
  .stats { display: flex; justify-content: center; gap: 24px; margin-top: 10px; font-size: 12px; font-weight: 700; color: #0B4D2C; }
  .pill { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 999px; padding: 6px 14px; }
  .sigs { display: flex; justify-content: space-between; align-items: flex-end; padding: 0 24px; margin-top: 12px; font-size: 12px; }
  .sig-box { width: 200px; border-top: 1.5px solid #0B4D2C; padding-top: 6px; font-weight: 700; color: #0f172a; }
</style>
</head>
<body>
  <div class="outer">
    <div class="inner">
      <div>
        <div class="inst">As-Sunnah Skill Development Institute (ASSDI) • SBMC</div>
        <div class="cert-title">Certificate of Course Completion</div>
        <div class="cert-sub">কোর্স সফলভাবে সমাপ্তির সনদপত্র</div>
      </div>
      <div>
        <div class="cert-sub">This certifies that</div>
        <div class="recipient">${escapeHtml(params.studentName)}</div>
        <div class="meta">
          Roll ID: <strong>${escapeHtml(params.studentIdNumber)}</strong> • Batch: <strong>${escapeHtml(params.batchName)}</strong> (${escapeHtml(params.level)})<br/>
          has successfully fulfilled all academic, practical, residential, and examination requirements of
          <strong>${escapeHtml(params.courseTitle)}</strong>.
        </div>
        <div class="stats">
          <div class="pill">Attendance: ${params.attendancePct}%</div>
          <div class="pill">Exams Passed: ${params.passedExams}</div>
          <div class="pill">Completed Date: ${escapeHtml(params.completedDate)}</div>
        </div>
      </div>
      <div class="sigs">
        <div class="sig-box">Academic Coordinator<br/>ASSDI • SBMC</div>
        <div style="font-size:11px;color:#475569;">Verified System Record • ID: ${escapeHtml(params.studentIdNumber)}</div>
        <div class="sig-box">Director / Principal<br/>As-Sunnah Foundation Skill Program</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const chromePdf = await renderHtmlToPdfViaChrome(html);
  if (chromePdf) return chromePdf;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setDrawColor(11, 77, 44);
  doc.setLineWidth(4);
  doc.rect(24, 24, 794, 547);
  doc.setFontSize(14);
  doc.text('AS-SUNNAH SKILL DEVELOPMENT INSTITUTE (SBMC)', 421, 90, { align: 'center' });
  doc.setFontSize(28);
  doc.text('Certificate of Course Completion', 421, 145, { align: 'center' });
  doc.setFontSize(22);
  doc.text(params.studentName, 421, 225, { align: 'center' });
  doc.setFontSize(13);
  doc.text(
    `Roll: ${params.studentIdNumber} | Batch: ${params.batchName} (${params.level}) | Course: ${params.courseTitle}`,
    421,
    275,
    { align: 'center' }
  );
  doc.text(
    `Attendance: ${params.attendancePct}% | Exams Passed: ${params.passedExams} | Completed: ${params.completedDate}`,
    421,
    315,
    { align: 'center' }
  );
  doc.text('Academic Coordinator', 160, 480, { align: 'center' });
  doc.text('Director / Principal', 680, 480, { align: 'center' });
  return Buffer.from(doc.output('arraybuffer'));
}

export async function generateStudentProfileCardImage(params: {
  studentIdNumber: string;
  registrationNo: string;
  fullName: string;
  fatherName?: string | null;
  phone?: string | null;
  email?: string | null;
  dateOfBirth?: string | null;
  bloodGroup?: string | null;
  batchName: string;
  level: string;
  trackLabel: string;
  seatLabel?: string | null;
  attendancePct: number;
  status: string;
}): Promise<{ buffer: Buffer; mimeType: string; extension: string }> {
  const fontsDir = path.join(process.cwd(), 'public', 'fonts');
  const fontFaces = buildExportFontFaces(fontsDir);

  const html = `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<style>${fontFaces}
  * { box-sizing: border-box; }
  body {
    margin: 0;
    width: 960px;
    height: 600px;
    background: #eef7f2;
    font-family: 'SolaimanLipi', 'Plus Jakarta Sans', sans-serif;
    padding: 24px;
    color: #0f172a;
  }
  .card {
    width: 100%;
    height: 100%;
    background: #ffffff;
    border-radius: 28px;
    border: 3px solid #0B4D2C;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-shadow: 0 20px 45px rgba(11, 77, 44, 0.14);
  }
  .banner {
    background: linear-gradient(135deg, #06381F 0%, #0B4D2C 60%, #13884D 100%);
    color: #ffffff;
    padding: 22px 32px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .brand-top { font-size: 13px; font-weight: 700; color: #bbf7d0; letter-spacing: 0.5px; }
  .name { font-size: 28px; font-weight: 800; margin: 4px 0 0; }
  .roll-pill {
    background: rgba(255,255,255,0.18);
    border: 1.5px solid rgba(255,255,255,0.45);
    padding: 10px 20px;
    border-radius: 16px;
    text-align: right;
  }
  .roll-num { font-size: 24px; font-weight: 800; font-family: 'Plus Jakarta Sans', monospace; }
  .body { padding: 26px 32px; flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
  .item { background: #f8fcf9; border: 1.5px solid #d1fae5; border-radius: 14px; padding: 12px 16px; }
  .lbl { font-size: 11px; font-weight: 700; color: #475569; display: block; margin-bottom: 4px; }
  .val { font-size: 15px; font-weight: 800; color: #062816; }
  .foot {
    padding: 14px 32px;
    background: #f1faf5;
    border-top: 1.5px solid #d1fae5;
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 700;
    color: #0B4D2C;
  }
</style>
</head>
<body>
  <div class="card">
    <div class="banner">
      <div>
        <div class="brand-top">AS-SUNNAH SKILL DEVELOPMENT INSTITUTE (SBMC) • DIGITAL PROFILE CARD</div>
        <div class="name">${escapeHtml(params.fullName)}</div>
      </div>
      <div class="roll-pill">
        <div style="font-size:11px;opacity:0.9;">STUDENT ROLL ID</div>
        <div class="roll-num">${escapeHtml(params.studentIdNumber)}</div>
      </div>
    </div>
    <div class="body">
      <div class="item"><span class="lbl">Batch & Level</span><span class="val">${escapeHtml(params.batchName)} (${escapeHtml(params.level)})</span></div>
      <div class="item"><span class="lbl">Trade / Division</span><span class="val">${escapeHtml(params.trackLabel || 'Common')}</span></div>
      <div class="item"><span class="lbl">Registration No</span><span class="val">${escapeHtml(params.registrationNo)}</span></div>
      <div class="item"><span class="lbl">Father's Name</span><span class="val">${escapeHtml(params.fatherName || '—')}</span></div>
      <div class="item"><span class="lbl">Contact Phone</span><span class="val">${escapeHtml(params.phone || '—')}</span></div>
      <div class="item"><span class="lbl">Email Address</span><span class="val">${escapeHtml(params.email || '—')}</span></div>
      <div class="item"><span class="lbl">Date of Birth / Blood Group</span><span class="val">${escapeHtml(params.dateOfBirth || '—')} | ${escapeHtml(params.bloodGroup || '—')}</span></div>
      <div class="item"><span class="lbl">Classroom / Table Seat</span><span class="val">${escapeHtml(params.seatLabel || 'Unassigned')}</span></div>
      <div class="item"><span class="lbl">Attendance & Status</span><span class="val">${params.attendancePct}% • ${escapeHtml(params.status)}</span></div>
    </div>
    <div class="foot">
      <span>Official Verified Student Profile Snapshot</span>
      <span>ASSDI SBMC Automation System</span>
    </div>
  </div>
</body>
</html>`;

  const chromeExe = await findChromeExecutable();
  if (chromeExe) {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'assdi-card-'));
    const htmlPath = path.join(tmpDir, 'card.html');
    const pngPath = path.join(tmpDir, 'card.png');
    try {
      await fs.writeFile(htmlPath, html, 'utf-8');
      await runChromeHeadless(
        [
          chromeExe,
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--allow-file-access-from-files',
          '--window-size=960,600',
          '--hide-scrollbars',
          `--screenshot=${pngPath}`,
          `file://${htmlPath}`,
        ],
        15000
      );
      const buf = await fs.readFile(pngPath);
      if (buf.length > 200) {
        return { buffer: buf, mimeType: 'image/png', extension: 'png' };
      }
    } catch {
      // Fall back cleanly if Chrome screenshot fails
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  // Fallback high-clarity PDF wrapped cleanly if screenshot unavailable
  const pdf = await generateExportBuffer({
    title: `Student Profile Card: ${params.fullName} (${params.studentIdNumber})`,
    columns: ['Field', 'Value'],
    rows: [
      ['Student ID', params.studentIdNumber],
      ['Batch', `${params.batchName} (${params.level})`],
      ['Phone / Email', `${params.phone || '-'} / ${params.email || '-'}`],
      ['Room Seat', params.seatLabel || 'Unassigned'],
      ['Status', params.status],
    ],
    format: 'pdf',
  });
  return pdf;
}
