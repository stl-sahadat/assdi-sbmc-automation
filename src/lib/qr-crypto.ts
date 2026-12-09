import crypto from 'crypto';
import { env as cfEnv } from 'cloudflare:workers';

function getQrSecret(): string {
  return (
    (cfEnv as unknown as { QR_HMAC_SECRET?: string })?.QR_HMAC_SECRET ||
    process.env.QR_HMAC_SECRET ||
    'assdi-sbmc-qr-hmac-secret-2026'
  );
}

/**
 * Generates a cryptographically unique, non-repeating QR token for a single class check-in window.
 * Format: SBMC1.<sessionId>.<nonce16>.<expiresAtSec>.<sig24>
 */
export function generateUniqueQrToken(sessionId: string, durationSeconds = 45): {
  token: string;
  nonce: string;
  expiresAt: Date;
  expiresInSeconds: number;
  durationSeconds: number;
} {
  const safeDuration = Math.min(3600, Math.max(10, Math.round(durationSeconds || 45)));
  const nowSec = Math.floor(Date.now() / 1000);
  const expiresAtSec = nowSec + safeDuration;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = `${sessionId}:${nonce}:${expiresAtSec}`;
  const sig = crypto.createHmac('sha256', getQrSecret()).update(payload).digest('hex').slice(0, 24);
  return {
    token: `SBMC1.${sessionId}.${nonce}.${expiresAtSec}.${sig}`,
    nonce,
    expiresAt: new Date(expiresAtSec * 1000),
    expiresInSeconds: safeDuration,
    durationSeconds: safeDuration,
  };
}

export function generateRotatingQrToken(sessionId: string, windowSeconds = 45): {
  token: string;
  expiresInSeconds: number;
  slot: number;
  windowSeconds: number;
} {
  const safeWindow = Math.min(3600, Math.max(10, Math.round(windowSeconds || 45)));
  const nowSec = Math.floor(Date.now() / 1000);
  const slot = Math.floor(nowSec / safeWindow);
  const expiresInSeconds = safeWindow - (nowSec % safeWindow);
  const payload = `${sessionId}:${slot}:${safeWindow}`;
  const sig = crypto.createHmac('sha256', getQrSecret()).update(payload).digest('hex').slice(0, 24);
  return {
    token: `SBMC.${sessionId}.${slot}.${safeWindow}.${sig}`,
    expiresInSeconds,
    slot,
    windowSeconds: safeWindow,
  };
}

export function verifyRotatingQrToken(
  token: string,
  expectedSessionId?: string,
  defaultWindowSeconds = 45
): { valid: boolean; sessionId?: string; isUniqueV1?: boolean; reason?: string } {
  const parts = token.trim().split('.');

  // New unique-per-generation token: SBMC1.<sessionId>.<nonce>.<expiresAtSec>.<sig>
  if (parts.length === 5 && parts[0] === 'SBMC1') {
    const [, sessionId, nonce, expiresAtStr, sig] = parts;
    const expiresAtSec = Number(expiresAtStr);
    if (!sessionId || !nonce || !Number.isFinite(expiresAtSec)) {
      return { valid: false, reason: 'Malformed QR token.' };
    }
    if (expectedSessionId && sessionId !== expectedSessionId) {
      return { valid: false, reason: 'QR token does not match this class session.' };
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec > expiresAtSec) {
      return { valid: false, reason: 'এই কিউআর কোডের মেয়াদ শেষ হয়ে গেছে। নতুন কিউআর কোড স্ক্যান করুন।' };
    }
    const payload = `${sessionId}:${nonce}:${expiresAtSec}`;
    const expectedSig = crypto.createHmac('sha256', getQrSecret()).update(payload).digest('hex').slice(0, 24);
    if (sig !== expectedSig) {
      return { valid: false, reason: 'Cryptographic signature mismatch.' };
    }
    return { valid: true, sessionId, isUniqueV1: true };
  }

  // Legacy rotating token compatibility
  if ((parts.length !== 4 && parts.length !== 5) || parts[0] !== 'SBMC') {
    return { valid: false, reason: 'Invalid QR token format' };
  }
  const sessionId = parts[1];
  const slotStr = parts[2];
  const windowSeconds = parts.length === 5 ? Math.min(3600, Math.max(10, Number(parts[3]))) : defaultWindowSeconds;
  const sig = parts.length === 5 ? parts[4] : parts[3];

  const slot = Number(slotStr);
  if (!Number.isFinite(slot) || !Number.isFinite(windowSeconds)) {
    return { valid: false, reason: 'Malformed QR slot' };
  }
  if (expectedSessionId && sessionId !== expectedSessionId) {
    return { valid: false, reason: 'QR token does not match this class session' };
  }

  const currentSlot = Math.floor(Math.floor(Date.now() / 1000) / windowSeconds);
  if (Math.abs(currentSlot - slot) > 1) {
    return { valid: false, reason: 'QR token has expired. Please scan the live code on the projector.' };
  }

  const payload = parts.length === 5 ? `${sessionId}:${slot}:${windowSeconds}` : `${sessionId}:${slot}`;
  const expectedSig = crypto
    .createHmac('sha256', getQrSecret())
    .update(payload)
    .digest('hex')
    .slice(0, 24);

  if (sig !== expectedSig) {
    return { valid: false, reason: 'Cryptographic signature mismatch' };
  }
  return { valid: true, sessionId, isUniqueV1: false };
}
