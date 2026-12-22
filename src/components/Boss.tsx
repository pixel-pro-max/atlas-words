import { useMemo } from 'react'
import { blobPath, seeded } from '../lib/blob'

export type BossMood = 'idle' | 'hit' | 'crit' | 'happy' | 'defeated'

interface Props {
  islandId: number
  words: { id: number; en: string }[]
  erased: number[]
  mood: BossMood
  /** Меняется на каждый удар, чтобы анимация проигрывалась заново */
  hitKey?: number
  className?: string
}

const W = 300
const H = 240

/** Чернильная клякса с глазами. Форма зависит от острова, на теле написаны трудные слова. */
export function Boss({ islandId, words, erased, mood, hitKey = 0, className }: Props) {
  const shape = useMemo(() => {
    const rng = seeded(islandId * 977 + 13)
    const body = blobPath(islandId * 31 + 7, { cx: 150, cy: 118, r: 118, wobble: 0.3, squash: 0.82 })
    // Капли снизу и брызги вокруг — у каждого босса свои
    const drips = Array.from({ length: 2 + Math.floor(rng() * 3) }, () => ({
      x: 70 + rng() * 160,
      len: 12 + rng() * 22,
      r: 6 + rng() * 6,
    }))
    const splats = Array.from({ length: 3 + Math.floor(rng() * 3) }, () => {
      const a = rng() * Math.PI * 2
      return { x: 150 + Math.cos(a) * (140 + rng() * 10), y: 118 + Math.sin(a) * (100 + rng() * 10), r: 3 + rng() * 5 }
    })
    const eyeGap = 34 + rng() * 14
    const eyeSize = 15 + rng() * 6
    return { body, drips, splats, eyeGap, eyeSize }
  }, [islandId])

  const anim = mood === 'crit' ? 'boss-crit' : mood === 'hit' ? 'boss-hit' : ''
  const ex = [150 - shape.eyeGap, 150 + shape.eyeGap]
  const ey = 58

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label="Босс">
      <g key={hitKey} className={anim} style={{ transformBox: 'fill-box', transformOrigin: '50% 80%' }}>
        <g className={mood === 'defeated' ? '' : 'boss-body'} opacity={mood === 'defeated' ? 0.35 : 1}>
          {shape.splats.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#FF6B54" stroke="#17224F" strokeWidth={2} />
          ))}
          {/* жёсткая тень */}
          <path d={shape.body} fill="#17224F" transform="translate(6 6)" />
          {shape.drips.map((d, i) => (
            <g key={i}>
              <rect x={d.x - d.r / 2} y={190} width={d.r} height={d.len + 10} fill="#FF6B54" stroke="#17224F" strokeWidth={2} />
              <circle cx={d.x} cy={200 + d.len} r={d.r * 0.8} fill="#FF6B54" stroke="#17224F" strokeWidth={2} />
            </g>
          ))}
          <path d={shape.body} fill="#FF6B54" stroke="#17224F" strokeWidth={3} />

          <Eyes ex={ex} ey={ey} size={shape.eyeSize} mood={mood} />
          <Mouth mood={mood} />

          {/* Трудные слова на теле */}
          {words.map((w, i) => {
            const col = i % 2
            const row = Math.floor(i / 2)
            const x = col === 0 ? 100 : 200
            const y = 118 + row * 19
            const gone = erased.includes(w.id)
            const len = Math.max(24, w.en.length * 7.2)
            return (
              <g key={w.id}>
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={600}
                  fontFamily="Golos Text, sans-serif"
                  fill="#17224F"
                  opacity={gone ? 0.3 : 1}
                  style={{ transition: 'opacity 250ms' }}
                >
                  {w.en}
                </text>
                {gone && (
                  <path
                    d={`M${x - len / 2},${y - 4} q${len / 4},-5 ${len / 2},0 t${len / 2},0`}
                    fill="none"
                    stroke="#F2EBDC"
                    strokeWidth={4}
                    strokeLinecap="round"
                    className="scribble"
                    style={{ ['--len' as string]: `${len * 1.2}` }}
                  />
                )}
              </g>
            )
          })}
        </g>
      </g>
    </svg>
  )
}

function Eyes({ ex, ey, size, mood }: { ex: number[]; ey: number; size: number; mood: BossMood }) {
  if (mood === 'hit' || mood === 'crit' || mood === 'defeated') {
    // Зажмурился: > <
    return (
      <g stroke="#17224F" strokeWidth={4} strokeLinecap="round" fill="none">
        <path d={`M${ex[0] - 10},${ey - 9} L${ex[0] + 8},${ey} L${ex[0] - 10},${ey + 9}`} />
        <path d={`M${ex[1] + 10},${ey - 9} L${ex[1] - 8},${ey} L${ex[1] + 10},${ey + 9}`} />
      </g>
    )
  }
  return (
    <g>
      {ex.map((x, i) => (
        <g key={i}>
          <circle cx={x} cy={ey} r={size} fill="#fff" stroke="#17224F" strokeWidth={3} />
          <circle cx={x + (i === 0 ? 3 : -3)} cy={ey + 5} r={size * 0.45} fill="#17224F" />
          <circle cx={x + (i === 0 ? 5 : -1)} cy={ey + 2} r={2} fill="#fff" />
        </g>
      ))}
      {/* Злые брови */}
      <path
        d={`M${ex[0] - size},${ey - size - 6} L${ex[0] + size * 0.8},${ey - size + 4}`}
        stroke="#17224F"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <path
        d={`M${ex[1] + size},${ey - size - 6} L${ex[1] - size * 0.8},${ey - size + 4}`}
        stroke="#17224F"
        strokeWidth={5}
        strokeLinecap="round"
      />
    </g>
  )
}

function Mouth({ mood }: { mood: BossMood }) {
  const d =
    mood === 'happy'
      ? 'M128,88 Q150,104 172,88'
      : mood === 'idle'
        ? 'M130,92 q5,-6 10,0 t10,0 t10,0 t10,0'
        : 'M134,94 Q150,84 166,94'
  return <path d={d} fill="none" stroke="#17224F" strokeWidth={4} strokeLinecap="round" />
}
