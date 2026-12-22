import type { WordLevel } from '../lib/srs'

/** Существо-слово: яйцо → птенец → боец → легенда. */
export function Creature({ level, seed = 0, className }: { level: WordLevel; seed?: number; className?: string }) {
  const tint = ['#FFC531', '#2FBF8F', '#FF6B54', '#FBF7EE'][seed % 4]
  const ink = '#17224F'
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      {level === 'egg' && (
        <g>
          <ellipse cx={32} cy={36} rx={17} ry={21} fill={tint} stroke={ink} strokeWidth={2.5} />
          <path d="M18 34 l6 -4 l5 5 l5 -6 l5 5 l6 -4" fill="none" stroke={ink} strokeWidth={2} strokeLinejoin="round" />
          <circle cx={26} cy={25} r={2.5} fill="#fff" opacity={0.8} />
        </g>
      )}
      {level !== 'egg' && (
        <g>
          {level === 'legend' && (
            <path d="M20 16 l4 -9 l8 7 l8 -7 l4 9 z" fill="#FFC531" stroke={ink} strokeWidth={2} strokeLinejoin="round" />
          )}
          <circle cx={32} cy={36} r={19} fill={tint} stroke={ink} strokeWidth={2.5} />
          {level === 'chick' && (
            <path d="M28 14 q4 -8 6 0" fill="none" stroke={ink} strokeWidth={2.5} strokeLinecap="round" />
          )}
          {(level === 'fighter' || level === 'legend') && (
            <>
              <path d="M13 28 Q32 20 51 28 L51 33 Q32 25 13 33 Z" fill="#FF6B54" stroke={ink} strokeWidth={2} />
              <path d="M51 30 l9 -3 l-2 7 z" fill="#FF6B54" stroke={ink} strokeWidth={2} strokeLinejoin="round" />
            </>
          )}
          <circle cx={25} cy={37} r={3} fill={ink} />
          <circle cx={39} cy={37} r={3} fill={ink} />
          <path d="M29 44 l3 4 l3 -4 z" fill="#FFC531" stroke={ink} strokeWidth={1.8} strokeLinejoin="round" />
          {level === 'chick' && (
            <path d="M13 40 q-5 2 -3 7 M51 40 q5 2 3 7" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" />
          )}
        </g>
      )}
    </svg>
  )
}
