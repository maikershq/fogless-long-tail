const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const INDEX: Record<string, number> = Object.fromEntries([...ALPHABET].map((c, i) => [c, i]));

/** Decode a base58 string to bytes. Returns null when the input is empty or has characters outside the alphabet. */
export function decodeBase58(input: string): Uint8Array | null {
  if (!input) return null;
  const bytes: number[] = [0];
  for (const char of input) {
    const value = INDEX[char];
    if (value === undefined) return null;
    let carry = value;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i]! * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  // Each leading '1' encodes one leading zero byte; the rest is the big-endian value without padding.
  const out = bytes.reverse();
  const leadingOnes = input.length - input.replace(/^1+/, '').length;
  const firstNonZero = out.findIndex((b) => b !== 0);
  const significant = firstNonZero === -1 ? [] : out.slice(firstNonZero);
  return Uint8Array.from([...new Array<number>(leadingOnes).fill(0), ...significant]);
}

export function encodeBase58(bytes: Uint8Array): string {
  const digits: number[] = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i]! << 8;
      digits[i] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = '';
  for (const byte of bytes) {
    if (byte !== 0) break;
    out += '1';
  }
  const trimmed = digits.reverse();
  const start = trimmed.findIndex((d) => d !== 0);
  if (start === -1) return out;
  for (let i = start; i < trimmed.length; i++) out += ALPHABET[trimmed[i]!];
  return out;
}

const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;

/** Base58 text of address length, whether or not it decodes to 32 bytes. */
export function looksLikeAddress(value: string): boolean {
  return ADDRESS_RE.test(value);
}

export function isAddress(value: string): boolean {
  return ADDRESS_RE.test(value) && decodeBase58(value)?.length === 32;
}

export function isSignature(value: string): boolean {
  return SIGNATURE_RE.test(value) && decodeBase58(value)?.length === 64;
}

export function shortAddress(value: string, keep = 4): string {
  if (value.length <= keep * 2 + 1) return value;
  return `${value.slice(0, keep)}…${value.slice(-keep)}`;
}
