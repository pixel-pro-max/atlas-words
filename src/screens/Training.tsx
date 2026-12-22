import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { SwipeCard } from '../components/SwipeCard'
import { TypeCard } from '../components/TypeCard'
import { buildQuestion } from '../lib/options'
import { fixTranslation, getOverview, loadSession, markKnown, recordAnswer, XP_PER_CORRECT, XP_PER_TYPED, type SessionItem } from '../lib/training'
import { formatWait } from '../lib/srs'
import type { Island, Word } from '../types'
import { maybeDropIdiom, type Idiom } from '../lib/idioms'
import { IdiomCard } from '../components/IdiomCard'
import { LevelToast } from '../components/LevelToast'

interface Mistake {
  word: Word
}

export function Training({ onExit }: { onExit: () => void }) {
  const [queue, setQueue] = useState<SessionItem[] | null>(null)
  const [pool, setPool] = useState<Word[]>([])
  const [islands, setIslands] = useState<Island[]>([])
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState({ ok: 0, bad: 0, known: 0 })
  const [mistakes, setMistakes] = useState<Mistake[]>([])
  const [round, setRound] = useState(0)
  const [idiom, setIdiom] = useState<Idiom | null>(null)
  const xp = useLiveQuery(() => db.player.get(1).then((p) => p?.xp ?? 0), [], 0)
  const overview = useLiveQuery(() => getOverview(), [index, round])

  useEffect(() => {
    let alive = true
    Promise.all([loadSession(), db.words.toArray(), db.islands.toArray()]).then(([q, all, isl]) => {
      if (!alive) return
      setQueue(q)
      setPool(all)
      setIslands(isl)
      setIndex(0)
      setScore({ ok: 0, bad: 0, known: 0 })
      setMistakes([])
    })
    return () => {
      alive = false
    }
  }, [round])

  const item = queue?.[index]
  const question = useMemo(
    () => (item && item.mode === 'swipe' && pool.length ? buildQuestion(item.word, pool) : null),
    [item, pool],
  )
  const islandName = islands.find((i) => i.id === item?.word.islandId)?.name

  const onAnswer = useCallback(
    (ok: boolean) => {
      if (!item) return
      setScore((s) => (ok ? { ...s, ok: s.ok + 1 } : { ...s, bad: s.bad + 1 }))
      if (!ok) setMistakes((m) => [...m, { word: item.word }])
      void recordAnswer(item.word.id, ok, undefined, Date.now(), item.mode === 'type' ? XP_PER_TYPED : XP_PER_CORRECT)
      // редкая находка — покажем после того, как карточка уйдёт
      if (ok) void maybeDropIdiom().then((found) => found && window.setTimeout(() => setIdiom(found), 800))
    },
    [item],
  )
  const onKnown = useCallback(() => {
    if (!item) return
    setScore((s) => ({ ...s, known: s.known + 1 }))
    void markKnown(item.word.id)
  }, [item])
  const onFix = useCallback(
    (ru: string) => {
      if (!item) return
      void fixTranslation(item.word.id, ru)
      setPool((p) => p.map((w) => (w.id === item.word.id ? { ...w, ru } : w)))
    },
    [item],
  )
  const onNext = useCallback(() => setIndex((i) => i + 1), [])

  const total = queue?.length ?? 0
  const done = queue !== null && index >= total
  const key = `${round}-${index}`

  return (
    <div className="min-h-full px-5 py-5 max-w-md mx-auto flex flex-col gap-5 overflow-x-hidden">
      <LevelToast />
      {idiom && <IdiomFound idiom={idiom} onClose={() => setIdiom(null)} />}
      <header className="flex items-center justify-between gap-3">
        <button className="btn btn-paper px-3" onClick={onExit} aria-label="На главную">←</button>
        <div className="flex-1">
          <div className="h-4 rounded-full border-2 border-ink bg-card overflow-hidden" aria-label="Прогресс">
            <div className="h-full bg-sun transition-all duration-300" style={{ width: `${total ? (Math.min(index, total) / total) * 100 : 0}%` }} />
          </div>
          <p className="text-xs mt-1 opacity-70">{total ? `${Math.min(index + 1, total)} / ${total}` : ''}</p>
        </div>
        <span className="ink-box rounded-full bg-sun px-3 py-1 font-display font-black text-sm">{xp} XP</span>
      </header>

      <main className="flex-1 flex flex-col justify-center pb-8">
        {queue === null && <p className="text-center">Загружаю…</p>}
        {item && !done && item.mode === 'swipe' && question && (
          <SwipeCard
            key={key}
            question={question}
            islandName={islandName}
            step={item.step}
            isNew={item.isNew}
            xpGain={XP_PER_CORRECT}
            onAnswer={onAnswer}
            onNext={onNext}
            onKnown={item.isNew ? onKnown : undefined}
            onFixTranslation={onFix}
          />
        )}
        {item && !done && item.mode === 'type' && (
          <TypeCard
            key={key}
            word={item.word}
            islandName={islandName}
            step={item.step}
            xpGain={XP_PER_TYPED}
            onAnswer={onAnswer}
            onNext={onNext}
            onFixTranslation={onFix}
          />
        )}
        {done && (
          <div className="ink-box rounded-2xl bg-card p-6 flex flex-col gap-4">
            {total === 0 ? (
              <>
                <h2 className="font-display font-black text-2xl text-center">Всё повторено</h2>
                <p className="text-center">
                  Новые слова на сегодня закончились.
                  {overview?.nextDueAt ? <> Следующее повторение {formatWait(overview.nextDueAt - Date.now())}.</> : null}
                </p>
              </>
            ) : (
              <>
                <h2 className="font-display font-black text-2xl text-center">Привал!</h2>
                <p className="text-lg text-center">
                  Верно: <b>{score.ok}</b> ✓ · Ошибок: <b>{score.bad}</b> ✗
                  {score.known > 0 && <> · Уже знал: <b>{score.known}</b></>}
                </p>
                {mistakes.length > 0 && (
                  <div>
                    <p className="text-sm opacity-70 mb-2">Ошибки вернутся через 10 минут:</p>
                    <ul className="flex flex-col gap-1">
                      {mistakes.map((m, i) => (
                        <li key={i} className="flex justify-between gap-3 border-b border-dashed border-ink/30 py-1">
                          <b lang="en">{m.word.en}</b>
                          <span>{m.word.ru}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
            {overview && overview.dueNow + overview.newLeftToday > 0 && (
              <button className="btn btn-sun text-lg" onClick={() => setRound((r) => r + 1)}>
                Продолжить ({overview.dueNow + overview.newLeftToday})
              </button>
            )}
            <button className="btn btn-paper" onClick={onExit}>На главную</button>
          </div>
        )}
      </main>
    </div>
  )
}

export function IdiomFound({ idiom, onClose }: { idiom: Idiom; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 bg-ink/40 flex items-center justify-center p-5" role="dialog" aria-label="Редкая находка">
      <div className="w-full max-w-sm flex flex-col gap-4">
        <p className="pop-in text-center font-display font-black text-2xl text-paper drop-shadow-[2px_2px_0_#17224F]">Редкая находка!</p>
        <IdiomCard idiom={idiom} fresh />
        <button className="btn btn-sun text-lg" onClick={onClose} autoFocus>
          В коллекцию
        </button>
      </div>
    </div>
  )
}
