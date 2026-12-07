// Deterministic randomness for the demo data.
//
// Every random draw is keyed by a calendar date and a named stream, e.g.
// rngFor("2026-03-14", "groceries"). The same date always produces the same
// purchases, so the history is stable across reloads and across days: opening
// the app tomorrow shows the same past, plus one new day.

/** FNV-1a: a small, fast string hash used to turn a key into a 32-bit seed. */
function hashString(key: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Mulberry32: a tiny seeded PRNG with good enough distribution for demo data. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Rng = () => number

export const rngFor = (date: string, stream: string): Rng => mulberry32(hashString(`${date}:${stream}`))

/** True with probability p. */
export const chance = (rng: Rng, p: number) => rng() < p

/** A dollar amount between lo and hi, in whole cents. */
export const centsBetween = (rng: Rng, lo: number, hi: number) => Math.round((lo + rng() * (hi - lo)) * 100)

/** Pick from weighted options: [[value, weight], ...]. */
export function pickWeighted<T>(rng: Rng, options: readonly (readonly [T, number])[]): T {
  const total = options.reduce((s, [, w]) => s + w, 0)
  let r = rng() * total
  for (const [value, weight] of options) {
    r -= weight
    if (r < 0) return value
  }
  return options[options.length - 1][0]
}

/** Standard normal draw (Box–Muller). */
export function normal(rng: Rng): number {
  const u = Math.max(rng(), Number.EPSILON)
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}
