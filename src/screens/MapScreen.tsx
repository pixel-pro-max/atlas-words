import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { blobPath, seeded } from '../lib/blob'
import { bossName, getIslandStatuses, type IslandStatus } from '../lib/boss'
import type { Island } from '../types'

interface Props {
  onBattle: (islandId: number) => void
  /** Остров, который только что открылся — проявляем его краской */
  revealIslandId?: number
}

const W = 360
const STEP_Y = 190
const TOP = 150

function layout(n: number) {
  const rng = seeded(4242)
  return Array.from({ length: n }, (_, i) => ({
    x: (i % 2 === 0 ? 112 : 248) + (rng() - 0.5) * 30,
    y: TOP + i * STEP_Y + (rng() - 0.5) * 24,
  }))
}

function routePath(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return ''
  let d = `M${pts[0].x},${pts[0].y}`
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const my = (a.y + b.y) / 2
    d += ` C${a.x},${my} ${b.x},${my} ${b.x},${b.y}`
  }
  return d
}

export function MapScreen({ onBattle, revealIslandId }: Props) {
  const data = useLiveQuery(async () => {
    const [all, statuses] = await Promise.all([db.islands.orderBy('order').toArray(), getIslandStatuses()])
    const islands = all.filter((i) => i.archipelago > 0)
    return { islands, statuses: new Map(statuses.map((s) => [s.islandId, s])) }
  })
  const [selected, setSelected] = useState<number | null>(revealIslandId ?? null)

  const islands = data?.islands ?? []
  const pts = useMemo(() => layout(islands.length), [islands.length])
  const height = TOP + Math.max(0, islands.length - 1) * STEP_Y + 140

  // Маршрут: сплошной пунктир до последнего открытого острова, дальше — бледный
  const lastOpen = islands.reduce((acc, isl, i) => (isl.unlocked ? i : acc), 0)
  const sel = islands.find((i) => i.id === selected)
  const selStatus = selected ? data?.statuses.get(selected) : undefined
  const prevOf = (isl: Island) => islands[islands.findIndex((i) => i.id === isl.id) - 1]

  return (
    <div className="min-h-full max-w-md mx-auto flex flex-col">
      <header className="flex items-center gap-3 px-5 pt-5 pb-2 sticky top-0 z-10 bg-paper/95">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] opacity-60">Архипелаг I</p>
          <h1 className="font-display font-black text-2xl leading-none">Первые острова</h1>
        </div>
      </header>

      <div className="px-2 pb-64">
        <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="group" aria-label="Карта островов">
          <defs>
            <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="8" height="8" fill="#F2EBDC" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="#17224F" strokeWidth="2" />
            </pattern>
          </defs>

          <Decor height={height} />

          <path d={routePath(pts.slice(0, lastOpen + 1))} fill="none" stroke="#17224F" strokeWidth={3} strokeDasharray="2 10" strokeLinecap="round" />
          <path
            d={routePath(pts.slice(lastOpen))}
            fill="none"
            stroke="#17224F"
            strokeOpacity={0.3}
            strokeWidth={3}
            strokeDasharray="2 10"
            strokeLinecap="round"
          />

          {islands.map((isl, i) => (
            <IslandMark
              key={isl.id}
              island={isl}
              status={data?.statuses.get(isl.id)}
              x={pts[i].x}
              y={pts[i].y}
              selected={selected === isl.id}
              reveal={revealIslandId === isl.id}
              onSelect={() => setSelected(isl.id)}
            />
          ))}
        </svg>
      </div>

      {sel && (
        <div className="fixed left-0 right-0 z-20 px-4" style={{ bottom: 'calc(72px + env(safe-area-inset-bottom))' }}>
          <section className="pop-in max-w-md mx-auto ink-box rounded-2xl bg-card p-4 flex flex-col gap-3" aria-live="polite">
            {sel.unlocked && selStatus ? (
              <IslandPanel island={sel} status={selStatus} onBattle={() => onBattle(sel.id)} />
            ) : (
              <>
                <h2 className="font-display font-black text-xl">Остров под штриховкой</h2>
                <p>
                  Откроется после победы над боссом острова «{prevOf(sel)?.name ?? '…'}».
                </p>
              </>
            )}
            <button className="text-sm underline underline-offset-4 opacity-70 min-h-[44px]" onClick={() => setSelected(null)}>
              Закрыть
            </button>
          </section>
        </div>
      )}
    </div>
  )
}

function IslandPanel({ island, status, onBattle }: { island: Island; status: IslandStatus; onBattle: () => void }) {
  const left = status.total - status.ready
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display font-black text-xl">{island.name}</h2>
        {status.bossDefeated && <span className="text-sm font-semibold">✓ босс повержен</span>}
      </div>
      <div>
        <div className="h-4 rounded-full border-2 border-ink bg-white overflow-hidden">
          <div className="h-full bg-mint" style={{ width: `${(status.ready / Math.max(1, status.total)) * 100}%` }} />
        </div>
        <p className="text-sm mt-1">
          На ступени 2 и выше: <b>{status.ready}</b> из {status.total} · встречено {status.seen}
        </p>
      </div>
      {status.bossAvailable ? (
        <>
          <p className="text-sm">
            Босс: <b>«{bossName(island.id)}»</b>. 10 HP, у тебя 3 жизни, на ответ 10 секунд.
          </p>
          <button className="btn bg-coral text-lg font-display font-black" onClick={onBattle}>
            {status.bossDefeated ? 'Реванш →' : 'В бой →'}
          </button>
        </>
      ) : (
        <p className="text-sm">
          Босс «{bossName(island.id)}» выйдет, когда все слова острова дойдут до ступени 2. Осталось: <b>{left}</b>.
        </p>
      )}
    </>
  )
}

interface MarkProps {
  island: Island
  status?: IslandStatus
  x: number
  y: number
  selected: boolean
  reveal: boolean
  onSelect: () => void
}

function IslandMark({ island, status, x, y, selected, reveal, onSelect }: MarkProps) {
  const land = useMemo(() => blobPath(island.id * 101 + 5, { cx: 0, cy: 0, r: 64, wobble: 0.34, squash: 0.72 }), [island.id])
  const locked = !island.unlocked
  const fill = island.bossDefeated ? '#2FBF8F' : '#FFC531'
  const label = locked ? 'закрытый остров' : `остров ${island.name}`

  return (
    <g
      transform={`translate(${x} ${y})`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      style={{ cursor: 'pointer', outline: 'none' }}
    >
      {/* зона нажатия больше самого острова */}
      <rect x={-80} y={-70} width={160} height={150} fill="transparent" />
      <path d={land} fill="#17224F" transform="translate(5 5)" />
      {/* «краска» острова; при проявлении растекается кругом */}
      {!locked && <path d={land} fill={fill} className={reveal ? 'paint-reveal' : ''} />}
      {/* штриховка сверху — для закрытых, а у проявляемого уходит */}
      {(locked || reveal) && <path d={land} fill="url(#hatch)" className={reveal ? 'hatch-fade' : ''} />}
      <path d={land} fill="none" stroke="#17224F" strokeWidth={selected ? 4 : 2.5} />
      {/* контурные линии рельефа */}
      {!locked && (
        <path d={land} fill="none" stroke="#17224F" strokeOpacity={0.25} strokeWidth={1.5} transform="scale(0.62)" />
      )}

      {locked ? (
        <text y={6} textAnchor="middle" fontFamily="Unbounded, sans-serif" fontWeight={900} fontSize={26} fill="#17224F">
          ?
        </text>
      ) : (
        <>
          <text y={-2} textAnchor="middle" fontFamily="Unbounded, sans-serif" fontWeight={900} fontSize={15} fill="#17224F">
            {island.name}
          </text>
          {status && (
            <text y={16} textAnchor="middle" fontFamily="Golos Text, sans-serif" fontWeight={600} fontSize={11} fill="#17224F">
              {status.ready}/{status.total}
            </text>
          )}
        </>
      )}

      {/* метка босса */}
      {!locked && !island.bossDefeated && (
        <g transform="translate(46 -38)">
          <circle r={status?.bossAvailable ? 15 : 12} fill="#FF6B54" stroke="#17224F" strokeWidth={2} />
          <circle cx={-4} cy={-2} r={3} fill="#fff" stroke="#17224F" strokeWidth={1} />
          <circle cx={4} cy={-2} r={3} fill="#fff" stroke="#17224F" strokeWidth={1} />
          {status?.bossAvailable && (
            <text y={-20} textAnchor="middle" fontFamily="Unbounded, sans-serif" fontWeight={900} fontSize={10} fill="#17224F">
              БОЙ!
            </text>
          )}
        </g>
      )}
      {island.bossDefeated && (
        <g transform="translate(40 -40) rotate(-12)">
          <rect x={-34} y={-11} width={68} height={22} rx={4} fill="#FBF7EE" stroke="#2FBF8F" strokeWidth={3} />
          <text y={5} textAnchor="middle" fontFamily="Unbounded, sans-serif" fontWeight={900} fontSize={10} fill="#2FBF8F">
            ПОКОРЁН
          </text>
        </g>
      )}
    </g>
  )
}

/** Роза ветров и волны — чтобы было похоже на старую карту */
function Decor({ height }: { height: number }) {
  const rng = seeded(77)
  const waves = Array.from({ length: Math.floor(height / 90) }, () => ({ x: 20 + rng() * 320, y: 60 + rng() * (height - 100) }))
  return (
    <g aria-hidden>
      <g transform="translate(316 44)" stroke="#17224F" strokeWidth={2} fill="#FBF7EE">
        <circle r={20} />
        <path d="M0,-28 L5,0 L0,28 L-5,0Z" fill="#FF6B54" />
        <path d="M-28,0 L0,5 L28,0 L0,-5Z" fill="#17224F" />
        <text y={-32} textAnchor="middle" fontSize={11} fontWeight={900} fill="#17224F" stroke="none" fontFamily="Unbounded, sans-serif">
          N
        </text>
      </g>
      {waves.map((w, i) => (
        <path
          key={i}
          d={`M${w.x},${w.y} q6,-6 12,0 t12,0 t12,0`}
          fill="none"
          stroke="#17224F"
          strokeOpacity={0.35}
          strokeWidth={2}
          strokeLinecap="round"
        />
      ))}
    </g>
  )
}
