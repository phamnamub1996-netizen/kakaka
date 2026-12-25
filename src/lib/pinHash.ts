const PIN_HASH_SALT = 'vinclub-withdraw-pin-v1:';

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Tạo mã băm SHA-256 (64 ký tự hex) cho mật khẩu rút tiền 6 số.
 * Không lưu hoặc truyền mã PIN gốc lên Firestore.
 */
export async function hashWithdrawPin(pin: string): Promise<string> {
  const normalized = pin.replace(/\D/g, '').slice(0, 6);
  const input = `${PIN_HASH_SALT}${normalized}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return toHex(digest);
  }
  // Fallback deterministic 64-char hex digest only when WebCrypto subtle is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const out = new Uint8Array(32);
  for (let i = 0; i < data.length; i++) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ data[i], 0x85ebca6b);
  }
  for (let i = 0; i < 32; i++) {
    h1 = Math.imul(h1 ^ (i + 17), 0x01000193);
    h2 = Math.imul(h2 ^ (i * 31), 0x85ebca6b);
    out[i] = ((h1 >>> ((i % 4) * 8)) ^ (h2 >>> (((i + 2) % 4) * 8))) & 0xff;
  }
  return toHex(out.buffer);
}

export async function verifyWithdrawPinHash(
  pin: string,
  expectedHash?: string | null,
): Promise<boolean> {
  if (!expectedHash || typeof expectedHash !== 'string' || expectedHash.length !== 64) {
    return false;
  }
  const normalized = pin.replace(/\D/g, '');
  if (normalized.length !== 6) return false;
  const computed = await hashWithdrawPin(normalized);
  return computed === expectedHash;
}
