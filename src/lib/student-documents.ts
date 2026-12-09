/**
 * Shared metadata & helper checks for student admission documents and missing-doc alerts.
 * Required documents per student:
 *   1. Student Photo (PHOTO)
 *   2. Either NID OR Birth Certificate (NID | BIRTH_CERT)
 */

export type StudentDocTypeKey = 'PHOTO' | 'NID' | 'BIRTH_CERT' | 'ACADEMIC_CERT' | 'MEDICAL' | 'OTHER';

export const STUDENT_DOC_TYPES: Array<{
  key: StudentDocTypeKey;
  bn: string;
  en: string;
  required: boolean;
}> = [
  { key: 'PHOTO', bn: 'শিক্ষার্থীর ছবি', en: 'Student Photo', required: true },
  { key: 'NID', bn: 'জাতীয় পরিচয়পত্র (NID)', en: 'National ID (NID)', required: true },
  { key: 'BIRTH_CERT', bn: 'জন্মনিবন্ধন সনদ', en: 'Birth Certificate', required: true },
  { key: 'ACADEMIC_CERT', bn: 'শিক্ষাগত সনদপত্র', en: 'Academic Certificate', required: false },
  { key: 'OTHER', bn: 'অন্যান্য কাগজপত্র', en: 'Other Document', required: false },
];

export const REQUIRED_DOC_KEYS: StudentDocTypeKey[] = ['PHOTO', 'NID', 'BIRTH_CERT'];

export function getDocTypeLabel(docType: string, isBangla = true): string {
  const matched = STUDENT_DOC_TYPES.find((d) => d.key === docType);
  if (!matched) return docType;
  return isBangla ? matched.bn : matched.en;
}

export function getMissingRequiredDocs(
  documents: Array<{ docType: string; isArchived?: boolean }>,
  hasProfilePhoto = false,
  hasIdentityNumber = false
): Array<{ key: string; bn: string; en: string }> {
  const present = new Set(
    (documents || [])
      .filter((d) => !d.isArchived)
      .map((d) => String(d.docType || '').toUpperCase())
  );

  const missing: Array<{ key: string; bn: string; en: string }> = [];

  if (!hasProfilePhoto && !present.has('PHOTO')) {
    missing.push({ key: 'PHOTO', bn: 'শিক্ষার্থীর ছবি', en: 'Student Photo' });
  }
  if (!hasIdentityNumber && !present.has('NID') && !present.has('BIRTH_CERT')) {
    missing.push({
      key: 'NID_OR_BIRTH_CERT',
      bn: 'NID অথবা জন্মনিবন্ধন',
      en: 'NID or Birth Certificate',
    });
  }

  return missing;
}

export function formatMissingDocsSummary(
  documents: Array<{ docType: string; isArchived?: boolean }>,
  isBangla = true,
  hasProfilePhoto = false,
  hasIdentityNumber = false
): string | null {
  const missing = getMissingRequiredDocs(documents, hasProfilePhoto, hasIdentityNumber);
  if (missing.length === 0) return null;
  const labels = missing.map((m) => (isBangla ? m.bn : m.en)).join(', ');
  return isBangla ? `বাকি তথ্য: ${labels}` : `Missing: ${labels}`;
}
