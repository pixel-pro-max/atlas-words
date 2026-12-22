/** Детерминированный генератор: одно и то же зерно — одна и та же форма. */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface BlobOptions {
  cx: number
  cy: number
  r: number
  points?: number
  /** Насколько неровный край: 0 — круг */
  wobble?: number
  /** Сплющивание по вертикали */
  squash?: number
}

/** Замкнутая гладкая клякса (Catmull-Rom → кубические кривые). */
export function blobPath(seed: number, { cx, cy, r, points, wobble = 0.22, squash = 0.88 }: BlobOptions): string {
  const rng = seeded(seed)
  const n = points ?? 7 + Math.floor(rng() * 4)
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.35
    const rr = r * (1 - wobble / 2 + rng() * wobble)
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * squash])
  }
  const p = (i: number) => pts[(i + n) % n]
  let d = `M${p(0)[0].toFixed(1)},${p(0)[1].toFixed(1)}`
  for (let i = 0; i < n; i++) {
    const [x0, y0] = p(i - 1)
    const [x1, y1] = p(i)
    const [x2, y2] = p(i + 1)
    const [x3, y3] = p(i + 2)
    const c1x = x1 + (x2 - x0) / 6
    const c1y = y1 + (y2 - y0) / 6
    const c2x = x2 - (x3 - x1) / 6
    const c2y = y2 - (y3 - y1) / 6
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`
  }
  return d + 'Z'
}
