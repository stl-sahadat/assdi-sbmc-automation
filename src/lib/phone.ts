/**
 * Normalizes Bangladeshi phone numbers and Bangla numerals (`০-৯`) into
 * canonical lookup candidates (`017XXXXXXXX`, `01700-000003`, raw loginId).
 */
export function normalizeIdentifier(rawInput: unknown): {
  raw: string;
  compact: string;
  localBd: string;
  hyphenated: string;
  candidates: string[];
} {
  const raw = String(rawInput || '')
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .trim();
  const compact = raw.replace(/[\s\-()]/g, '');
  let localBd = compact.replace(/^\+?88/, '');
  if (/^1[3-9]\d{8}$/.test(localBd)) {
    localBd = `0${localBd}`;
  }
  const hyphenated =
    localBd.length === 11 && localBd.startsWith('01')
      ? `${localBd.slice(0, 5)}-${localBd.slice(5)}`
      : localBd;

  const candidates = Array.from(new Set([raw, compact, localBd, hyphenated].filter(Boolean)));
  return { raw, compact, localBd, hyphenated, candidates };
}
