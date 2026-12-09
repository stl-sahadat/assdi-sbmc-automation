import * as XLSX from 'xlsx';
import { unzipSync, strFromU8 } from 'fflate';
import path from 'path';
import { normalizeIdentifier } from '@/lib/phone';

export interface ParsedBatchStudent {
  rollNo: string;
  fullName: string;
  phone: string;
  fatherName: string;
  batchName: string;
  email?: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  address?: string;
  nidNumber?: string;
  birthCertNumber?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  trackGroup?: string;
  level?: string;
  educationBackground?: string;
}

export interface ParsedSheetGroup {
  name: string;
  students: ParsedBatchStudent[];
}

export function toEnDigits(val: unknown): string {
  return String(val ?? '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

function isPlaceholderValue(val: string): boolean {
  const t = val.trim().toLowerCase();
  return !t || /^(নাই|নেই|না|none|null|undefined|n\/a|-|—)$/.test(t);
}

export function isGenericSheetOrFileName(raw: string): boolean {
  const t = String(raw || '').trim();
  if (!t) return true;
  return /^(sheet\d*|worksheet\d*|__all_sheets__|__all__|page\d*|table\d*|data|students?|certificate\s*new|google\s*sheet.*|google\s*doc.*|untitled.*|document\d*)$/i.test(
    t
  );
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function normalizeBloodGroup(raw: string): string | undefined {
  const m = toEnDigits(raw).toUpperCase().match(/\b(A|B|AB|O)\s*[+-]\b|\b(A|B|AB|O)[+-](?=\s|$|,)/i);
  if (!m) return undefined;
  return m[0].replace(/\s+/g, '').toUpperCase();
}

function normalizeDateToken(raw: string): string | undefined {
  const clean = toEnDigits(raw).trim();
  if (!clean || isPlaceholderValue(clean)) return undefined;
  const iso = clean.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (iso) {
    const dt = new Date(`${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`);
    return isNaN(dt.getTime()) ? undefined : dt.toISOString().slice(0, 10);
  }
  const dmy = clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) {
    const dt = new Date(`${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`);
    return isNaN(dt.getTime()) ? undefined : dt.toISOString().slice(0, 10);
  }
  const parsed = new Date(clean);
  if (!isNaN(parsed.getTime()) && parsed.getFullYear() >= 1950 && parsed.getFullYear() <= 2020) {
    return parsed.toISOString().slice(0, 10);
  }
  return undefined;
}

function normalizeTrackToken(raw: string): string | undefined {
  const t = toEnDigits(raw).trim().toLowerCase();
  if (!t || isPlaceholderValue(t)) return undefined;
  if (/creative[\s_-]*a|ক্রিয়েটিভ[\s_-]*(?:এ|a)/i.test(t)) return 'CREATIVE_A';
  if (/creative[\s_-]*b|ক্রিয়েটিভ[\s_-]*(?:বি|b)/i.test(t)) return 'CREATIVE_B';
  if (/business|বিজনেস|ব্যবসা/i.test(t)) return 'BUSINESS';
  return undefined;
}

function normalizeLevelToken(raw: string): string | undefined {
  const t = toEnDigits(raw).trim().toLowerCase();
  if (!t || isPlaceholderValue(t)) return undefined;
  if (/level[\s_-]*2|লেভেল[\s_-]*2|\bl2\b/i.test(t)) return 'LEVEL_2';
  if (/level[\s_-]*1|লেভেল[\s_-]*1|\bl1\b/i.test(t)) return 'LEVEL_1';
  return undefined;
}

function normalizeDawahToken(raw: string): string | undefined {
  const t = raw.trim().toLowerCase();
  if (!t || isPlaceholderValue(t)) return undefined;
  if (/qawmi|কওমি/i.test(t)) return 'QAWMI';
  if (/aliya|আলিয়া/i.test(t)) return 'ALIYA';
  if (/general|জেনারেল/i.test(t)) return 'GENERAL';
  return undefined;
}

function getMergedCellText(worksheet: XLSX.WorkSheet | undefined, rowIdx: number, colIdx: number): string {
  if (!worksheet || colIdx < 0 || !Array.isArray(worksheet['!merges'])) return '';
  for (const m of worksheet['!merges']) {
    if (rowIdx >= m.s.r && rowIdx <= m.e.r && colIdx >= m.s.c && colIdx <= m.e.c) {
      const addr = XLSX.utils.encode_cell({ r: m.s.r, c: m.s.c });
      const cell = worksheet[addr];
      if (cell && cell.v !== undefined && cell.v !== null) {
        return String(cell.v).trim();
      }
    }
  }
  return '';
}

function parseTabularRows(
  rawRows: unknown[][],
  options: {
    sheetName?: string;
    batchOverride?: string;
    fallbackFileName?: string;
    worksheet?: XLSX.WorkSheet;
  }
): ParsedBatchStudent[] {
  if (!rawRows || rawRows.length < 2) return [];

  let headerIdx = 0;
  for (let i = 0; i < Math.min(rawRows.length, 8); i++) {
    const row = rawRows[i];
    if (
      Array.isArray(row) &&
      row.some((cell) => /roll|রোল|name|নাম|student|শিক্ষার্থী|phone|মোবাইল|ফোন/i.test(String(cell || '')))
    ) {
      headerIdx = i;
      break;
    }
  }

  let bannerBatchTitle = '';
  for (let i = 0; i < headerIdx; i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    for (const cell of row) {
      const txt = String(cell || '').trim();
      if (
        txt.length >= 2 &&
        txt.length <= 60 &&
        !isGenericSheetOrFileName(txt) &&
        !/^(as-sunnah|আস-সুন্নাহ|student\s*list|শিক্ষার্থী\s*তালিকা|sl|ক্রমিক)/i.test(txt)
      ) {
        bannerBatchTitle = txt;
        break;
      }
    }
    if (bannerBatchTitle) break;
  }

  const headers: string[] = (rawRows[headerIdx] || []).map((h) => String(h || '').trim().toLowerCase());

  let rollCol = headers.findIndex((h) => /^(roll|রোল|roll_no|roll_num|roll_number|রোল\s*নং|রোল\s*নম্বর)$/i.test(h));
  if (rollCol === -1) rollCol = headers.findIndex((h) => /roll|রোল/i.test(h));
  if (rollCol === -1) rollCol = headers.findIndex((h) => /^(id|আইডি|student_id|আইডি নং|sl|ক্রমিক)$/i.test(h));

  let nameCol = headers.findIndex((h) => /student_name|শিক্ষার্থীর\s*নাম|full\s*name/i.test(h));
  if (nameCol === -1) {
    nameCol = headers.findIndex(
      (h) => /name|নাম|student|শিক্ষার্থী/i.test(h) && !/father|পিতা|বাবা|guardian|অভিভাবক|mother|মাতা|batch|ব্যাচ/i.test(h)
    );
  }

  const fatherCol = headers.findIndex(
    (h) =>
      (/father|পিতা|বাবার\s*নাম|পিতার\s*নাম/i.test(h) ||
        (/guardian|অভিভাবক/i.test(h) && !/phone|মোবাইল|ফোন|mobile|contact|নাম্বার|number/i.test(h))) &&
      !/phone|মোবাইল|ফোন|mobile|contact|নাম্বার|number/i.test(h)
  );

  let phoneCol = headers.findIndex(
    (h) => /phone|মোবাইল|ফোন|mobile|contact|নাম্বার|number/i.test(h) && !/guardian|অভিভাবক|জরুরী|emergency|roll|রোল/i.test(h)
  );
  if (phoneCol === -1) {
    phoneCol = headers.findIndex((h) => /phone|মোবাইল|ফোন|mobile|contact/i.test(h));
  }

  const batchCol = headers.findIndex((h) => /batch|ব্যাচ|শ্রেণি|ক্লাস|class|course|কোর্স/i.test(h));
  const emailCol = headers.findIndex((h) => /email|e-mail|gmail|ইমেইল|জিমেইল/i.test(h));
  const dobCol = headers.findIndex((h) => /dob|birth.*date|date.*birth|জন্ম.*তারিখ/i.test(h));
  const bloodCol = headers.findIndex((h) => /blood|রক্ত/i.test(h));
  const addressCol = headers.findIndex((h) => /address|ঠিকানা|village|গ্রাম|জেলা/i.test(h));
  const nidCol = headers.findIndex((h) => /\bnid\b|national.*id|এনআইডি|জাতীয়.*পরিচয়/i.test(h));
  const birthCertCol = headers.findIndex((h) => /birth.*cert|জন্ম.*নিবন্ধন|brc/i.test(h));
  const emergencyNameCol = headers.findIndex(
    (h) => (/emergency|জরুরি|জরুরী|guardian|অভিভাবক/i.test(h)) && !/phone|মোবাইল|ফোন|mobile|number|নাম্বার/i.test(h) && headers.indexOf(h) !== fatherCol
  );
  const emergencyPhoneCol = headers.findIndex(
    (h) => /emergency.*(phone|mobile|no|contact)|guardian.*(phone|mobile)|জরুরি.*(ফোন|মোবাইল|নাম্বার)|অভিভাবক.*(ফোন|মোবাইল)/i.test(h)
  );
  const trackCol = headers.findIndex((h) => /track|group|division|গ্রুপ|বিভাগ|ট্রেড/i.test(h));
  const levelCol = headers.findIndex((h) => /level|লেভেল/i.test(h));
  const dawahCol = headers.findIndex((h) => /dawah|education|দাওয়াহ|মাধ্যম|শিক্ষা/i.test(h));

  const cleanFileBase = String(options.fallbackFileName || '')
    .replace(/\.(xlsx|xls|csv|docx|pdf)$/i, '')
    .trim();

  const list: ParsedBatchStudent[] = [];
  let autoSeq = 1;

  for (let i = headerIdx + 1; i < rawRows.length; i++) {
    const r = rawRows[i];
    if (!Array.isArray(r) || r.length === 0) continue;

    const nameVal = nameCol !== -1 ? String(r[nameCol] || '').trim() : '';
    if (!nameVal || /^(name|নাম|student_name|শিক্ষার্থীর নাম)$/i.test(nameVal)) continue;

    const rawRoll = rollCol !== -1 ? String(r[rollCol] || '').trim() : '';
    let rollVal = toEnDigits(rawRoll).replace(/[#,\s]/g, '').trim();
    if (/roll|রোল/i.test(rollVal)) continue;

    const rawPhone = phoneCol !== -1 ? String(r[phoneCol] || '').trim() : '';
    const { localBd, raw: rawNormPhone } = normalizeIdentifier(rawPhone);
    const cleanPhoneCandidate = localBd || rawNormPhone.replace(/[^\d+]/g, '');
    const phoneVal = !isPlaceholderValue(rawPhone) && cleanPhoneCandidate.length >= 6 ? cleanPhoneCandidate : '';

    const rawFather = fatherCol !== -1 ? String(r[fatherCol] || '').trim() : '';
    const fatherVal = isPlaceholderValue(rawFather) ? '' : rawFather;

    const cellText = (colIdx: number) => {
      if (colIdx === -1) return '';
      const raw = String(r[colIdx] || '').trim();
      return isPlaceholderValue(raw) ? '' : raw;
    };

    const rawEmail = cellText(emailCol);
    const emailVal = rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : undefined;
    const dobVal = dobCol !== -1 ? normalizeDateToken(cellText(dobCol)) : undefined;
    const bloodVal = bloodCol !== -1 ? normalizeBloodGroup(cellText(bloodCol)) : undefined;
    const addressVal = cellText(addressCol) || undefined;
    const nidRaw = toEnDigits(cellText(nidCol)).replace(/[^\d]/g, '');
    const nidVal = nidRaw.length >= 8 ? nidRaw : undefined;
    const birthCertRaw = toEnDigits(cellText(birthCertCol)).replace(/[^\d]/g, '');
    const birthCertVal = birthCertRaw.length >= 8 ? birthCertRaw : undefined;
    const emergencyNameVal = cellText(emergencyNameCol) || undefined;
    const rawEmergPhone = cellText(emergencyPhoneCol);
    const emergNorm = rawEmergPhone ? normalizeIdentifier(rawEmergPhone) : null;
    const emergencyPhoneVal = emergNorm ? (emergNorm.localBd || emergNorm.raw.replace(/[^\d+]/g, '') || undefined) : undefined;
    const trackVal = trackCol !== -1 ? normalizeTrackToken(cellText(trackCol)) : undefined;
    const levelVal = levelCol !== -1 ? normalizeLevelToken(cellText(levelCol)) : undefined;
    const dawahVal = dawahCol !== -1 ? normalizeDawahToken(cellText(dawahCol)) : undefined;

    let detectedBatch = options.batchOverride?.trim() || '';
    if (!detectedBatch && batchCol !== -1) {
      const directColVal = r[batchCol] !== undefined && r[batchCol] !== null ? String(r[batchCol]).trim() : '';
      detectedBatch = directColVal || getMergedCellText(options.worksheet, i, batchCol);
    }
    if (!detectedBatch && options.sheetName && !isGenericSheetOrFileName(options.sheetName)) {
      detectedBatch = options.sheetName.trim();
    }
    if (!detectedBatch && bannerBatchTitle) {
      detectedBatch = bannerBatchTitle;
    }
    if (!detectedBatch && cleanFileBase && !isGenericSheetOrFileName(cleanFileBase)) {
      detectedBatch = cleanFileBase;
    }
    if (!detectedBatch) {
      if (/^\d{4}$/.test(rollVal)) {
        detectedBatch = `SBMC ${rollVal.slice(0, 2)}`;
      } else {
        detectedBatch = 'SBMC Batch';
      }
    }

    if (!rollVal) {
      const batchDigits = toEnDigits(detectedBatch).match(/\d+/)?.[0] || '01';
      rollVal = `${batchDigits}${String(autoSeq).padStart(2, '0')}`;
      autoSeq += 1;
    }

    list.push({
      rollNo: rollVal,
      fullName: nameVal,
      phone: phoneVal,
      fatherName: fatherVal,
      batchName: detectedBatch,
      ...(emailVal ? { email: emailVal } : {}),
      ...(dobVal ? { dateOfBirth: dobVal } : {}),
      ...(bloodVal ? { bloodGroup: bloodVal } : {}),
      ...(addressVal ? { address: addressVal } : {}),
      ...(nidVal ? { nidNumber: nidVal } : {}),
      ...(birthCertVal ? { birthCertNumber: birthCertVal } : {}),
      ...(emergencyNameVal ? { emergencyContactName: emergencyNameVal } : {}),
      ...(emergencyPhoneVal ? { emergencyContactPhone: emergencyPhoneVal } : {}),
      ...(trackVal ? { trackGroup: trackVal } : {}),
      ...(levelVal ? { level: levelVal } : {}),
      ...(dawahVal ? { educationBackground: dawahVal } : {}),
    });
  }

  return list;
}

function parseLooseLinesToStudents(
  lines: string[],
  defaultBatchName: string,
  batchOverride?: string
): ParsedBatchStudent[] {
  const delimitedRows: string[][] = [];
  for (const line of lines) {
    const hasExplicitDelimiter = /\t|\||;/.test(line);
    const parts = hasExplicitDelimiter
      ? line.split(/\t|\||;/).map((p) => p.trim())
      : line
          .split(/ {2,}/)
          .map((p) => p.trim())
          .filter(Boolean);
    if (parts.filter(Boolean).length >= 2 || (hasExplicitDelimiter && parts.length >= 3)) {
      delimitedRows.push(parts);
    }
  }

  // Try structured tabular detection first if at least 2 multi-column lines exist
  if (delimitedRows.length >= 2) {
    const structured = parseTabularRows(delimitedRows, {
      sheetName: defaultBatchName,
      batchOverride,
      fallbackFileName: defaultBatchName,
    });
    if (structured.length > 0) return structured;
  }

  // Fallback line-by-line extraction (handles plain Docs / PDF lines with Roll, Name, Phone, Email, Blood Group, DOB, Batch)
  let bannerBatch = '';
  for (const line of lines.slice(0, 6)) {
    if (
      line.length >= 2 &&
      line.length <= 60 &&
      /(?:sbmc|batch|ব্যাচ|creative|business)/i.test(line) &&
      !/(?:01[3-9]\d{8})/.test(toEnDigits(line))
    ) {
      bannerBatch = line.trim();
      break;
    }
  }

  const resolvedDefaultBatch =
    batchOverride?.trim() ||
    bannerBatch ||
    (!isGenericSheetOrFileName(defaultBatchName) ? defaultBatchName.trim() : 'SBMC Batch');

  const students: ParsedBatchStudent[] = [];
  let seq = 1;

  for (const rawLine of lines) {
    const trimmedRaw = rawLine.trim();
    if (/^(sl|ক্রমিক|roll|রোল|name|নাম)\b/i.test(trimmedRaw)) continue;

    const enLine = toEnDigits(trimmedRaw);
    const phoneMatch = enLine.match(/(?:\+?88)?0?1[3-9]\d[\d\s-]{7,10}/);
    const emailMatch = enLine.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    // Support both "3901 Name" and "1 3901 Name" (serial + roll)
    const slAndRollMatch = enLine.match(/^\d{1,3}[\s.,)|-]+\s*(\d{3,6})[\s.,):|-]+/);
    const rollPrefixMatch = slAndRollMatch ? null : enLine.match(/^(\d{2,6})[\s.,):|-]+/);

    if (!phoneMatch && !slAndRollMatch && !rollPrefixMatch) continue;

    const rawPhone = phoneMatch ? phoneMatch[0].trim() : '';
    const { localBd, raw: rawNorm } = normalizeIdentifier(rawPhone);
    const phone = rawPhone ? localBd || rawNorm.replace(/[^\d+]/g, '') : '';

    let remainder = enLine;
    let rollNo = '';
    if (slAndRollMatch) {
      rollNo = slAndRollMatch[1].trim();
      remainder = remainder.replace(slAndRollMatch[0], ' ');
    } else if (rollPrefixMatch) {
      rollNo = rollPrefixMatch[1].trim();
      remainder = remainder.replace(rollPrefixMatch[0], ' ');
    }
    if (phoneMatch) {
      remainder = remainder.replace(phoneMatch[0], ' ');
    }
    const email = emailMatch ? emailMatch[0].trim() : undefined;
    if (emailMatch) {
      remainder = remainder.replace(emailMatch[0], ' ');
    }

    const bloodMatch = remainder.match(/(?:^|\s)(AB[+-]|A[+-]|B[+-]|O[+-])(?=\s|,|\||;|$)/i);
    const bloodGroup = bloodMatch ? bloodMatch[1].toUpperCase() : undefined;
    if (bloodMatch) {
      remainder = remainder.replace(bloodMatch[0], ' ');
    }

    const dobMatch = remainder.match(/\b(\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4})\b/);
    const dateOfBirth = dobMatch ? normalizeDateToken(dobMatch[1]) : undefined;
    if (dobMatch) {
      remainder = remainder.replace(dobMatch[0], ' ');
    }

    const nidMatch = remainder.match(/\b(\d{10}|\d{13}|\d{17})\b/);
    const nidNumber = nidMatch ? nidMatch[1] : undefined;
    if (nidMatch) {
      remainder = remainder.replace(nidMatch[0], ' ');
    }

    const trackGroup = normalizeTrackToken(remainder);
    if (trackGroup) {
      remainder = remainder.replace(/\b(?:creative[\s_-]*[ab]|business)\b/gi, ' ');
    }

    const level = normalizeLevelToken(remainder);
    if (level) {
      remainder = remainder.replace(/\b(?:level[\s_-]*[12]|l[12])\b/gi, ' ');
    }

    const educationBackground = normalizeDawahToken(remainder);
    if (educationBackground) {
      remainder = remainder.replace(/\b(?:qawmi|aliya|general)\b/gi, ' ');
    }

    const batchInlineMatch = remainder.match(/\b((?:SBMC|Batch|ব্যাচ)\s*[-:]?\s*\d{1,3})\b/i);
    const batchName =
      batchOverride?.trim() ||
      (batchInlineMatch ? batchInlineMatch[1].replace(/\s+/g, ' ').trim() : resolvedDefaultBatch);

    if (batchInlineMatch) {
      remainder = remainder.replace(batchInlineMatch[0], ' ');
    }

    const cleanParts = remainder
      .split(/\t|\||,|;| {2,}/)
      .map((p) => p.replace(/^[-–—:.\s]+|[-–—:.\s]+$/g, '').trim())
      .filter((p) => p.length >= 2 && !isPlaceholderValue(p));

    const fullName = cleanParts[0] || remainder.replace(/[|,;\t]+/g, ' ').trim();
    const fatherName = cleanParts.length >= 2 ? cleanParts[1] : '';
    const address = cleanParts.length >= 3 ? cleanParts.slice(2).join(', ') : undefined;

    if (fullName.length < 2) continue;
    if (!rollNo) {
      const batchDigits = toEnDigits(batchName).match(/\d+/)?.[0] || '01';
      rollNo = `${batchDigits}${String(seq).padStart(2, '0')}`;
      seq += 1;
    }

    students.push({
      rollNo,
      fullName,
      phone,
      fatherName,
      batchName,
      ...(email ? { email } : {}),
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(bloodGroup ? { bloodGroup } : {}),
      ...(address ? { address } : {}),
      ...(nidNumber ? { nidNumber } : {}),
      ...(trackGroup ? { trackGroup } : {}),
      ...(level ? { level } : {}),
      ...(educationBackground ? { educationBackground } : {}),
    });
  }

  if (students.length === 0) {
    // Handle multi-line PDF table dumps where each cell (e.g. Roll on one line, Name on next) is split across lines
    const groupedRecords: string[] = [];
    let currentFields: string[] = [];
    for (const rawLine of lines) {
      const en = toEnDigits(rawLine).trim();
      if (/^(sl|ক্রমিক|roll|রোল|name|নাম|phone|মোবাইল|father|পিতা|email|ইমেইল|batch|ব্যাচ)$/i.test(en)) continue;
      if (/^\d{3,6}$/.test(en)) {
        if (currentFields.length >= 2) groupedRecords.push(currentFields.join(' | '));
        currentFields = [en];
      } else if (currentFields.length > 0 && currentFields.length < 8) {
        currentFields.push(rawLine.trim());
      }
    }
    if (currentFields.length >= 2) groupedRecords.push(currentFields.join(' | '));
    if (groupedRecords.length > 0) {
      return parseLooseLinesToStudents(groupedRecords, defaultBatchName, batchOverride);
    }
  }

  return students;
}

function extractXmlCellText(cellXml: string): string {
  const paragraphMatches = cellXml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [cellXml];
  const paragraphTexts = paragraphMatches.map((pXml) => {
    const runs = pXml.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
    return decodeXmlEntities(runs.map((r) => r.replace(/<[^>]+>/g, '')).join('')).trim();
  });
  return paragraphTexts.filter(Boolean).join(' ').trim();
}

export function parseDocxBuffer(buffer: Buffer, fileName: string, batchOverride?: string): ParsedSheetGroup[] {
  const unzipped = unzipSync(new Uint8Array(buffer));
  const docEntry = unzipped['word/document.xml'];
  if (!docEntry) {
    throw new Error('ডক্স (.docx) ফাইলের ভেতরে মূল ডকুমেন্ট ডেটা পাওয়া যায়নি।');
  }
  const xml = strFromU8(docEntry);
  const baseName = fileName.replace(/\.(docx|doc)$/i, '').trim();

  // Extract heading/title before tables to catch batch title in document header
  const beforeFirstTable = xml.split(/<w:tbl[\s>]/)[0] || '';
  const headingRuns = (beforeFirstTable.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [])
    .map((p) => {
      const tMatches = p.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
      return decodeXmlEntities(tMatches.map((t) => t.replace(/<[^>]+>/g, '')).join('')).trim();
    })
    .filter(Boolean);
  const docHeadingBatch =
    headingRuns.find(
      (line) =>
        line.length >= 2 &&
        line.length <= 60 &&
        /(?:sbmc|batch|ব্যাচ|creative|business)/i.test(line) &&
        !/^(as-sunnah|আস-সুন্নাহ|student\s*list|শিক্ষার্থী\s*তালিকা)/i.test(line)
    ) || (!isGenericSheetOrFileName(baseName) ? baseName : '');

  const tables = xml.match(/<w:tbl[\s>][\s\S]*?<\/w:tbl>/g) || [];
  const collected: ParsedBatchStudent[] = [];

  for (const tbl of tables) {
    const rowXmlList = tbl.match(/<w:tr[\s>][\s\S]*?<\/w:tr>/g) || [];
    const rawRows: string[][] = rowXmlList.map((tr) => {
      const cellXmlList = tr.match(/<w:tc[\s>][\s\S]*?<\/w:tc>/g) || [];
      return cellXmlList.map((tc) => extractXmlCellText(tc));
    });
    const parsedFromTable = parseTabularRows(rawRows, {
      sheetName: docHeadingBatch || baseName,
      batchOverride,
      fallbackFileName: baseName,
    });
    collected.push(...parsedFromTable);
  }

  if (collected.length === 0) {
    const allParagraphs = (xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [])
      .map((p) => {
        const tMatches = p.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [];
        return decodeXmlEntities(tMatches.map((t) => t.replace(/<[^>]+>/g, '')).join('')).trim();
      })
      .filter((line) => line.length > 2);
    collected.push(...parseLooseLinesToStudents(allParagraphs, docHeadingBatch || baseName, batchOverride));
  }

  // Deduplicate by rollNo
  const seen = new Set<string>();
  const unique = collected.filter((st) => {
    if (seen.has(st.rollNo)) return false;
    seen.add(st.rollNo);
    return true;
  });

  return [{ name: docHeadingBatch || fileName, students: unique }];
}

export function parseWorkbookBuffer(buffer: Buffer, fileName: string, batchOverride?: string): ParsedSheetGroup[] {
  const wb = XLSX.read(buffer, { type: 'buffer', raw: true });
  const baseName = fileName.replace(/\.(xlsx|xls|csv)$/i, '').trim();

  return wb.SheetNames.map((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false });
    const students = parseTabularRows(rawRows, {
      sheetName,
      batchOverride,
      fallbackFileName: baseName,
      worksheet: ws,
    });
    return { name: sheetName, students };
  });
}

export async function parseUploadedBatchFile(
  file: File,
  batchOverride?: string
): Promise<{ fileName: string; sheets: ParsedSheetGroup[] }> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const ext = path.extname(file.name).toLowerCase().replace('.', '');

  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
    return { fileName: file.name, sheets: parseWorkbookBuffer(buffer, file.name, batchOverride) };
  }

  if (ext === 'docx') {
    return { fileName: file.name, sheets: parseDocxBuffer(buffer, file.name, batchOverride) };
  }

  if (ext === 'pdf') {
    const pdfParse = (await import('pdf-parse')).default;
    const parsed = await pdfParse(buffer);
    const lines = (parsed.text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 1);
    const baseName = file.name.replace(/\.pdf$/i, '').trim();
    const students = parseLooseLinesToStudents(lines, baseName, batchOverride);
    return { fileName: file.name, sheets: [{ name: baseName || file.name, students }] };
  }

  throw new Error(`অসমর্থিত ফাইল ফরম্যাট: .${ext} (শুধু .xlsx, .xls, .csv, .docx, বা .pdf ব্যবহার করুন)`);
}
