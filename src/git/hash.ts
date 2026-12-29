/**
 * Deterministic 40-hex-char pseudo-SHA for ts-git-sim objects.
 * Not cryptographic — it only needs to be stable and collision-safe
 * at game scale so puzzles are reproducible and saves are portable.
 */
export function hashString(input: string): string {
  let out = '';
  for (let seed = 0; seed < 5; seed++) {
    let h = (0x811c9dc5 ^ Math.imul(seed + 1, 0x9e3779b9)) >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    out += h.toString(16).padStart(8, '0');
  }
  return out;
}

export function shortHash(hash: string): string {
  return hash.slice(0, 7);
}
