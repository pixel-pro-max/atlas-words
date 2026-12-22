import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { LESSONS, lessonStates, type LessonState } from '../lib/grammar'

interface Props {
  onLesson: (lessonId: number) => void
  onReview: () => void
}

/** Тропа правил: стоянки одна за другой, следующая открывается после предыдущей. */
export function GrammarPath({ onLesson, onReview }: Props) {
  const progress = useLiveQuery(() => db.grammar.toArray(), [], [])
  const states = lessonStates(progress)
  const stars = new Map(progress.map((p) => [p.lessonId, p.stars]))
  const due = LESSONS.filter((l) => states.get(l.id) === 'review')
  const doneCount = LESSONS.filter((l) => states.get(l.id) !== 'open' && states.get(l.id) !== 'locked').length
  const totalStars = progress.reduce((s, p) => s + p.stars, 0)

  return (
    <div className="min-h-full px-5 py-8 max-w-md mx-auto flex flex-col gap-6 pb-28">
      <header>
        <p className="text-xs uppercase tracking-[0.3em] opacity-60">Тропа правил</p>
        <h1 className="font-display font-black text-3xl leading-none mt-1">Грамматика</h1>
        <p className="mt-2 opacity-75">
          Пройдено {doneCount} из {LESSONS.length} · звёзд {totalStars} из {LESSONS.length * 3}
        </p>
      </header>

      {due.length > 0 && (
        <button className="ink-box rounded-2xl bg-sun p-4 text-left min-h-[72px] -rotate-1 active:translate-x-[3px] active:translate-y-[3px] transition-transform" onClick={onReview}>
          <span className="block font-display font-black text-lg">Разминка правил →</span>
          <span className="block text-sm">
            Пора освежить: {due.map((l) => l.title).join(', ')}
          </span>
        </button>
      )}

      <ol className="relative flex flex-col gap-4">
        {/* пунктирный маршрут */}
        <span aria-hidden className="absolute left-[34px] top-6 bottom-6 border-l-[3px] border-dashed border-ink/40" />
        {LESSONS.map((l, i) => {
          const st = states.get(l.id) as LessonState
          return (
            <li key={l.id} className={'relative ' + (i % 2 ? 'ml-6' : '')}>
              <Station n={i + 1} title={l.title} short={l.short} state={st} stars={stars.get(l.id) ?? 0} onClick={() => onLesson(l.id)} />
            </li>
          )
        })}
      </ol>
      <p className="text-sm text-center opacity-60">Пройденное правило возвращается на разминку через 1, 3, 7, 14 дней — чтобы не забылось.</p>
    </div>
  )
}

function Station({ n, title, short, state, stars, onClick }: { n: number; title: string; short: string; state: LessonState; stars: number; onClick: () => void }) {
  const locked = state === 'locked'
  const bg = state === 'open' ? 'bg-sun' : state === 'review' ? 'bg-coral' : state === 'done' ? 'bg-mint' : 'bg-card'
  return (
    <button
      className={'w-full flex items-center gap-3 text-left min-h-[72px] ' + (locked ? 'cursor-not-allowed' : 'group')}
      onClick={onClick}
      disabled={locked}
      aria-label={`Урок ${n}: ${title}. ${locked ? 'Закрыт' : state === 'open' ? 'Открыт' : state === 'review' ? 'Пора повторить' : 'Пройден'}`}
    >
      <span className={`relative shrink-0 w-[52px] h-[52px] rounded-full border-2 border-ink shadow-hard flex items-center justify-center font-display font-black text-xl ${bg} ${locked ? 'overflow-hidden' : ''}`}>
        {locked && <span aria-hidden className="absolute inset-0 hatch opacity-40" />}
        <span className="relative">{locked ? '🔒' : n}</span>
      </span>
      <span className={'flex-1 ink-box rounded-xl bg-card px-3 py-2 transition-transform group-active:translate-x-[3px] group-active:translate-y-[3px] ' + (locked ? 'opacity-50' : '')}>
        <span className="block font-display font-bold leading-tight" lang="en">{title}</span>
        <span className="block text-sm opacity-70">{short}</span>
        {!locked && state !== 'open' && (
          <span className="block text-sm mt-0.5" aria-label={`${stars} из 3 звёзд`}>
            {[0, 1, 2].map((k) => (
              <span key={k} className={k < stars ? 'text-sun drop-shadow-[1px_1px_0_#17224F]' : 'opacity-25'}>★</span>
            ))}
            {state === 'review' && <span className="ml-2 text-xs font-semibold bg-coral border border-ink rounded px-1.5 py-0.5">пора повторить</span>}
          </span>
        )}
        {state === 'open' && <span className="block text-xs font-semibold mt-1">Новое правило · ≈5 минут</span>}
      </span>
    </button>
  )
}
