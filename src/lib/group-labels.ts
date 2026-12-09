export type TrackGroupKey = 'COMMON' | 'CREATIVE_A' | 'CREATIVE_B' | 'BUSINESS';
export type EnglishLevelKey = 'LEVEL_1' | 'LEVEL_2';
export type DawahFilterKey = 'ALEM' | 'GENERAL';

export const TRACK_GROUP_OPTIONS: Array<{ key: TrackGroupKey; bn: string; en: string }> = [
  { key: 'CREATIVE_A', bn: 'Creative A', en: 'Creative A' },
  { key: 'CREATIVE_B', bn: 'Creative B', en: 'Creative B' },
  { key: 'BUSINESS', bn: 'Business', en: 'Business' },
];

export const ENGLISH_LEVEL_OPTIONS: Array<{ key: EnglishLevelKey; bn: string; en: string }> = [
  { key: 'LEVEL_1', bn: 'English Level 1', en: 'English Level 1' },
  { key: 'LEVEL_2', bn: 'English Level 2', en: 'English Level 2' },
];

export const DAWAH_GROUP_OPTIONS: Array<{ key: DawahFilterKey; bn: string; en: string }> = [
  { key: 'ALEM', bn: 'Dawah (Alem)', en: 'Dawah (Alem)' },
  { key: 'GENERAL', bn: 'Dawah (General)', en: 'Dawah (General)' },
];

/**
 * Extracts individual SBMC batch number from the leading digits of a student's roll number.
 * Example: "3901" -> "39", "4015" -> "40", "4120" -> "41", "4208" -> "42".
 */
export function inferRollBatchNumber(rollNo: unknown): string | null {
  const clean = String(rollNo ?? '')
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .trim();
  const match = clean.match(/^(\d{2})/);
  return match ? match[1] : null;
}

export function inferCycleLabel(batchName: string, explicitCycle?: string | null): string {
  const cleanExplicit = String(explicitCycle || '').trim();
  if (cleanExplicit) return cleanExplicit;

  const clean = String(batchName || '')
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .trim();

  // Match range like "(39-41)" or "39-41" or "42 to 45"
  const rangeMatch = clean.match(/(\d{1,3})\s*(?:-|to|–|—)\s*(\d{1,3})/i);
  if (rangeMatch) {
    return `${rangeMatch[1]}-${rangeMatch[2]}`;
  }

  return clean || 'SBMC';
}

export function formatTrackLabel(trackKey: string | null | undefined, cycleLabel?: string | null, isBangla = true): string {
  const found = TRACK_GROUP_OPTIONS.find((t) => t.key === trackKey);
  if (!found) return '';
  const base = isBangla ? found.bn : found.en;
  return cycleLabel ? `${base} (${cycleLabel})` : base;
}

export function formatEnglishLevelLabel(levelKey: string | null | undefined, cycleLabel?: string | null, isBangla = true): string {
  const found = ENGLISH_LEVEL_OPTIONS.find((l) => l.key === levelKey) || ENGLISH_LEVEL_OPTIONS[0];
  const base = isBangla ? found.bn : found.en;
  return cycleLabel ? `${base} (${cycleLabel})` : base;
}

export function getDawahGroupKey(educationBackground?: string | null): DawahFilterKey {
  const norm = String(educationBackground || 'GENERAL').trim().toUpperCase();
  return norm === 'ALIYA' || norm === 'QAWMI' ? 'ALEM' : 'GENERAL';
}

export function formatDawahLabel(educationBackground: string | null | undefined, _cycleLabel?: string | null, isBangla = true): string {
  const key = getDawahGroupKey(educationBackground);
  const found = DAWAH_GROUP_OPTIONS.find((dOpt) => dOpt.key === key)!;
  return isBangla ? found.bn : found.en;
}

export function normalizeTrackInput(raw: unknown): TrackGroupKey | null {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (/(creative[\s_-]*a|ক্রিয়েটিভ[\s_-]*এ|cr[\s_-]*a)/i.test(s)) return 'CREATIVE_A';
  if (/(creative[\s_-]*b|ক্রিয়েটিভ[\s_-]*বি|cr[\s_-]*b)/i.test(s)) return 'CREATIVE_B';
  if (/(business|accounting|বিজনেস|একাউন্টিং|অ্যাকাউন্টিং)/i.test(s)) return 'BUSINESS';
  if (/(common|basic|সাধারণ|none)/i.test(s)) return 'COMMON';
  return null;
}

export function normalizeLevelInput(raw: unknown): EnglishLevelKey | null {
  const s = String(raw || '')
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .trim()
    .toLowerCase();
  if (!s) return null;
  if (/(level[\s_-]*2|লেভেল[\s_-]*2|^2$|advance)/i.test(s)) return 'LEVEL_2';
  if (/(level[\s_-]*1|লেভেল[\s_-]*1|^1$|basic|beginner)/i.test(s)) return 'LEVEL_1';
  return null;
}

export function normalizeEducationInput(raw: unknown): 'GENERAL' | 'ALIYA' | 'QAWMI' | null {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (/(qawmi|কওমি|কওমী|dawra)/i.test(s)) return 'QAWMI';
  if (/(aliya|আলিয়া|আলিয়া|alim|আলেম|madrasa|মাদ্রাসা|মাদরাসা)/i.test(s)) return 'ALIYA';
  if (/(general|জেনারেল)/i.test(s)) return 'GENERAL';
  return null;
}

export const SESSION_AUDIENCE_OPTIONS: Array<{ value: string; labelBn: string; labelEn: string }> = [
  { value: 'BATCH_39', labelBn: 'SBMC 39', labelEn: 'SBMC 39' },
  { value: 'BATCH_40', labelBn: 'SBMC 40', labelEn: 'SBMC 40' },
  { value: 'BATCH_41', labelBn: 'SBMC 41', labelEn: 'SBMC 41' },
  { value: 'CREATIVE_A', labelBn: 'Creative A (39-41)', labelEn: 'Creative A (39-41)' },
  { value: 'CREATIVE_B', labelBn: 'Creative B (39-41)', labelEn: 'Creative B (39-41)' },
  { value: 'BUSINESS', labelBn: 'Business (39-41)', labelEn: 'Business (39-41)' },
  { value: 'ALL', labelBn: 'SBMC (39-41) — ৩ ব্যাচ একসাথে', labelEn: 'SBMC (39-41) — Combined Batches' },
];

export function formatSessionAudienceLabel(
  audience: string | null | undefined,
  batch?: { name?: string | null; code?: string | null; cycleLabel?: string | null } | null,
  isBangla = true
): string {
  const aud = String(audience || 'ALL').trim().toUpperCase();
  const cycle = batch ? inferCycleLabel(batch.name || '', batch.cycleLabel) : '39-41';
  const bracketCycle = /\d+\s*-\s*\d+/.test(cycle) ? ` (${cycle})` : ' (39-41)';

  if (aud.startsWith('BATCH_')) {
    return `SBMC ${aud.slice(6)}`;
  }
  if (aud === 'CREATIVE_A') return `Creative A${bracketCycle}`;
  if (aud === 'CREATIVE_B') return `Creative B${bracketCycle}`;
  if (aud === 'BUSINESS') return `Business${bracketCycle}`;
  if (aud === 'GENERAL') return isBangla ? `জেনারেল${bracketCycle}` : `General${bracketCycle}`;
  if (aud === 'MADRASA') return isBangla ? `মাদ্রাসা${bracketCycle}` : `Madrasa${bracketCycle}`;

  if (aud === 'ALL' || aud === 'COMBINED') {
    return isBangla ? `কম্বাইন ক্লাস${bracketCycle}` : `Combined${bracketCycle}`;
  }
  if (batch?.name) return batch.name;
  return isBangla ? 'SBMC (39-41)' : 'SBMC (39-41)';
}

export function buildSessionStudentWhere(batchId: string, audience?: string | null): Record<string, any> {
  const aud = String(audience || 'ALL').trim().toUpperCase();
  const where: Record<string, any> = { batchId, status: { in: ['ACTIVE', 'COMPLETED'] } };

  if (aud.startsWith('BATCH_')) {
    const prefix = aud.slice(6).replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch))).trim();
    if (prefix) where.studentIdNumber = { startsWith: prefix };
  } else if (aud === 'CREATIVE_A' || aud === 'CREATIVE_B' || aud === 'BUSINESS') {
    where.trackGroup = aud;
  } else if (aud === 'GENERAL') {
    where.educationBackground = 'GENERAL';
  } else if (aud === 'MADRASA') {
    where.educationBackground = { in: ['ALIYA', 'QAWMI'] };
  }
  return where;
}

export function doesStudentMatchSession(
  student: {
    batchId: string;
    studentIdNumber: string;
    trackGroup?: string | null;
    educationBackground?: string | null;
  },
  session: { batchId: string; audience?: string | null }
): boolean {
  if (student.batchId !== session.batchId) return false;
  const aud = String(session.audience || 'ALL').trim().toUpperCase();
  if (!aud || aud === 'ALL') return true;
  if (aud.startsWith('BATCH_')) {
    const prefix = aud.slice(6).trim();
    const cleanRoll = String(student.studentIdNumber || '').replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch))).trim();
    return cleanRoll.startsWith(prefix);
  }
  if (aud === 'CREATIVE_A' || aud === 'CREATIVE_B' || aud === 'BUSINESS') {
    return student.trackGroup === aud;
  }
  if (aud === 'GENERAL') {
    return student.educationBackground === 'GENERAL';
  }
  if (aud === 'MADRASA') {
    return student.educationBackground === 'ALIYA' || student.educationBackground === 'QAWMI';
  }
  return true;
}

export interface CoordinatorBatchOption {
  value: string;
  label: string;
}

export interface CoordinatorBatchInput {
  id: string;
  name: string;
  cycleLabel?: string | null;
  rollBatches?: Array<{ batchNumber: string; count?: number }> | null;
}

function deriveRollBatchNumbers(batch: CoordinatorBatchInput): string[] {
  if (batch.rollBatches && batch.rollBatches.length > 0) {
    return batch.rollBatches.map((rb) => String(rb.batchNumber).trim()).filter(Boolean);
  }
  const rangeMatch = `${batch.cycleLabel || ''} ${batch.name || ''}`.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start <= 10) {
      const nums: string[] = [];
      for (let i = start; i <= end; i += 1) nums.push(String(i));
      return nums;
    }
  }
  return [];
}

/**
 * Uniform Coordinator/Admin batch selector options:
 * [All Batches, SBMC (39-41), SBMC 39, SBMC 40, SBMC 41, Creative A (39-41), Creative B (39-41), Business (39-41)]
 * Never displays student counts.
 */
export function buildCoordinatorBatchOptions(
  batches: CoordinatorBatchInput[],
  opts?: {
    isBangla?: boolean;
    allValue?: string;
    allLabelBn?: string;
    allLabelEn?: string;
    includeAll?: boolean;
    includeTracks?: boolean;
  }
): CoordinatorBatchOption[] {
  const isBangla = opts?.isBangla ?? true;
  const allValue = opts?.allValue ?? '';
  const allLabelBn = opts?.allLabelBn ?? 'সকল ব্যাচ';
  const allLabelEn = opts?.allLabelEn ?? 'All Batches';
  const includeAll = opts?.includeAll ?? true;
  const includeTracks = opts?.includeTracks ?? true;

  const list: CoordinatorBatchOption[] = [];
  if (includeAll) {
    list.push({ value: allValue, label: isBangla ? allLabelBn : allLabelEn });
  }

  for (const b of batches) {
    list.push({ value: `batch:${b.id}`, label: b.name });
    for (const num of deriveRollBatchNumbers(b)) {
      list.push({
        value: `roll:${b.id}:${num}`,
        label: `SBMC ${num}`,
      });
    }
  }

  if (includeTracks) {
    const first = batches[0];
    const cycleLabel = first ? inferCycleLabel(first.name, first.cycleLabel) : '39-41';
    const bracketCycle = /\d+\s*[-–]\s*\d+/.test(cycleLabel) ? ` (${cycleLabel})` : ' (39-41)';
    for (const t of TRACK_GROUP_OPTIONS) {
      list.push({
        value: `track:${t.key}`,
        label: `${t.en}${bracketCycle}`,
      });
    }
  }

  return list;
}

export function matchesCoordinatorBatchFilter(
  filterVal: string | null | undefined,
  item: {
    batchId?: string | null;
    studentIdNumber?: string | null;
    trackGroup?: string | null;
    audience?: string | null;
  }
): boolean {
  const f = String(filterVal || '').trim();
  if (!f || f === 'ALL') return true;
  if (f.startsWith('batch:')) {
    return item.batchId === f.slice(6);
  }
  if (f.startsWith('roll:')) {
    const [, targetBId, prefix] = f.split(':');
    if (targetBId && item.batchId && item.batchId !== targetBId) return false;
    if (item.studentIdNumber) {
      return inferRollBatchNumber(item.studentIdNumber) === prefix;
    }
    if (item.audience) {
      const aud = String(item.audience).toUpperCase();
      return aud === 'ALL' || aud === `BATCH_${prefix}`;
    }
    return true;
  }
  if (f.startsWith('track:')) {
    const key = f.slice(6);
    if (item.trackGroup) return item.trackGroup === key;
    if (item.audience) {
      const aud = String(item.audience).toUpperCase();
      return aud === 'ALL' || aud === key;
    }
    return false;
  }
  return item.batchId === f;
}
