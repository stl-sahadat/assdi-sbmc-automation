import fs from 'fs/promises';
import path from 'path';

const MAX_INLINE_DATA_URL_BYTES = 1500 * 1024; // 1.5 MB fits safely inside D1 TEXT

/**
 * Encodes an uploaded file as a self-contained data URL for serverless/D1 portability,
 * falling back to local disk when running on a Node.js host with writable filesystem.
 */
export async function storeUploadedFile(
  buffer: Buffer,
  mimeType: string,
  diskSubdir: string,
  originalName: string
): Promise<string> {
  if (buffer.length <= MAX_INLINE_DATA_URL_BYTES) {
    const safeMime = mimeType || 'application/octet-stream';
    return `data:${safeMime};base64,${buffer.toString('base64')}`;
  }

  try {
    const dir = path.join(process.cwd(), 'uploads', diskSubdir);
    await fs.mkdir(dir, { recursive: true });
    const safeName = `${Date.now()}_${originalName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const storedPath = path.join(dir, safeName);
    await fs.writeFile(storedPath, buffer);
    return storedPath;
  } catch {
    throw new Error('ফাইলের সাইজ ১.৫ মেগাবাইটের বেশি; অনুগ্রহ করে ছোট ফাইল দিন অথবা ড্রাইভ লিংক ব্যবহার করুন।');
  }
}

/**
 * Reads a stored file from either an inline base64 data URL or a local disk path.
 */
export async function readStoredFile(fileUrlOrPath: string | null | undefined): Promise<Buffer | null> {
  if (!fileUrlOrPath) return null;
  if (fileUrlOrPath.startsWith('data:')) {
    const commaIdx = fileUrlOrPath.indexOf(',');
    if (commaIdx === -1) return null;
    return Buffer.from(fileUrlOrPath.slice(commaIdx + 1), 'base64');
  }
  try {
    return await fs.readFile(fileUrlOrPath);
  } catch {
    return null;
  }
}
