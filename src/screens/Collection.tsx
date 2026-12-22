import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { Creature } from '../components/Creature'
import { IdiomCard } from '../components/IdiomCard'
import { LEVEL_LABEL, levelForStep, type WordLevel } from '../lib/srs'
import { IDIOMS } from '../lib/idioms'

type Filter = 'all' | WordLevel

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'egg', label: 'Яйца' },
  { id: 'chick', label: 'Птенцы' },
  { id: 'fighter', label: 'Бойцы' },
  { id: 'legend', label: 'Легенды' },
]

export function Collection() {
  const [filter, setFilter] = useState<Filter>('all')
  const [tab, setTab] = useState<'words' | 'idioms'>('words')
  const data = useLiveQuery(async () => {
    const progress = await db.progress.toArray()
    const words = await db.words.bulkGet(progress.map((p) => p.wordId))
    const found = await db.found.toArray()
    return {
      items: progress
        .map((p, i) => ({ p, w: words[i] }))
        .filter((x): x is { p: typeof x.p; w: NonNullable<typeof x.w> } => !!x.w)
        .sort((a, b) => b.p.step - a.p.step || a.w.rank - b.w.rank),
      found: new Map(found.map((f) => [f.idiomId, f.foundAt])),
    }
  })

  const counts = useMemo(() => {
    const c: Record<WordLevel, number> = { egg: 0, chick: 0, fighter: 0, legend: 0 }
    data?.items.forEach(({ p }) => c[levelForStep(p.step)]++)
    return c
  }, [data])
  const items = (data?.items ?? []).filter(({ p }) => filter === 'all' || levelForStep(p.step) === filter)

  return (
    <div className="min-h-full px-5 py-6 max-w-md mx-auto flex flex-col gap-4 pb-28">
      <header>
        <p className="text-xs uppercase tracking-[0.3em] opacity-60">Альбом</p>
        <h1 className="font-display font-black text-3xl leading-none mt-1">Коллекция</h1>
      </header>

      <div className="grid grid-cols-2 gap-2" role="tablist">
        <button role="tab" aria-selected={tab === 'words'} className={'btn ' + (tab === 'words' ? 'btn-sun' : 'btn-paper')} onClick={() => setTab('words')}>
          Наклейки · {data?.items.length ?? 0}
        </button>
        <button role="tab" aria-selected={tab === 'idioms'} className={'btn ' + (tab === 'idioms' ? 'btn-sun' : 'btn-paper')} onClick={() => setTab('idioms')}>
          Идиомы · {data?.found.size ?? 0}/{IDIOMS.length}
        </button>
      </div>

      {tab === 'words' && (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 no-scrollbar">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                className={
                  'shrink-0 min-h-[44px] px-3 rounded-full border-2 border-ink text-sm font-semibold ' +
                  (filter === f.id ? 'bg-ink text-paper' : 'bg-card')
                }
                onClick={() => setFilter(f.id)}
                aria-pressed={filter === f.id}
              >
                {f.label}
                {f.id !== 'all' && <span className="opacity-60"> {counts[f.id]}</span>}
              </button>
            ))}
          </div>

          {items.length === 0 ? (
            <p className="text-center opacity-70 py-10">
              {data?.items.length ? 'Здесь пока никого.' : 'Наклейки появятся, когда начнёшь учить слова.'}
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-3">
              {items.map(({ p, w }) => {
                const level = levelForStep(p.step)
                const legend = level === 'legend'
                return (
                  <li
                    key={w.id}
                    className={
                      'relative rounded-2xl bg-card p-2 flex flex-col items-center text-center ' +
                      (legend ? 'border-[3px] border-sun shadow-[0_0_0_2px_#17224F,4px_4px_0_2px_#17224F]' : 'border-2 border-ink shadow-hard')
                    }
                    style={{ rotate: `${((w.id * 37) % 7) - 3}deg` }}
                    title={`${LEVEL_LABEL[level]}, ступень ${p.step}`}
                  >
                    <Creature level={level} seed={w.id} className="w-12 h-12" />
                    <span className="font-display font-bold text-sm leading-tight break-all" lang="en">{w.en}</span>
                    <span className="text-xs opacity-70 leading-tight">{w.ru}</span>
                    <span className="text-[10px] uppercase tracking-wider mt-1 opacity-60">{LEVEL_LABEL[level]}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {tab === 'idioms' && (
        <>
          <p className="text-sm opacity-70">
            Редкие карточки. Изредка выпадают за верные ответы и всегда — за победу над боссом.
          </p>
          <ul className="flex flex-col gap-3">
            {IDIOMS.map((idiom) => (
              <li key={idiom.id}>
                <IdiomCard idiom={idiom} locked={!data?.found.has(idiom.id)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
