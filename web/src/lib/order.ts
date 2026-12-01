/**
 * Lightweight lexicographical ordering helper for `order_val`.
 * Generates midpoint strings so reordering a single item only updates one row.
 */
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = ALPHABET.length;

function charToDigit(ch: string | undefined): number {
  if (!ch) return 0;
  const idx = ALPHABET.indexOf(ch);
  return idx >= 0 ? idx : 0;
}

export function getOrderBetween(prev: string | null | undefined, next: string | null | undefined): string {
  const a = prev ?? '';
  const b = next ?? '';

  if (!a && !b) return 'V';
  if (!a) {
    const first = charToDigit(b[0]);
    if (first > 1) return ALPHABET[Math.floor(first / 2)];
    return '0' + getOrderBetween('', b.slice(1) || 'V');
  }
  if (!b) {
    const first = charToDigit(a[0]);
    if (first < BASE - 2) return ALPHABET[Math.floor((first + BASE - 1) / 2)];
    return a + 'V';
  }

  let i = 0;
  let prefix = '';
  while (true) {
    const d1 = i < a.length ? charToDigit(a[i]) : 0;
    const d2 = i < b.length ? charToDigit(b[i]) : BASE - 1;
    if (d1 === d2) {
      prefix += ALPHABET[d1];
      i++;
      continue;
    }
    if (d2 - d1 > 1) {
      return prefix + ALPHABET[Math.floor((d1 + d2) / 2)];
    }
    prefix += ALPHABET[d1];
    i++;
    // Now we just need something strictly greater than remaining `a`
    const nextDigit = i < a.length ? charToDigit(a[i]) : 0;
    const mid = Math.floor((nextDigit + BASE) / 2);
    if (mid > nextDigit && mid < BASE) {
      return prefix + ALPHABET[mid];
    }
    prefix += ALPHABET[BASE - 1];
    return prefix + 'V';
  }
}

export function compareOrderVal(
  a: { order_val: string | null; created_at: number },
  b: { order_val: string | null; created_at: number }
): number {
  const oa = a.order_val ?? '';
  const ob = b.order_val ?? '';
  if (oa !== ob) return oa < ob ? -1 : 1;
  return a.created_at - b.created_at;
}
