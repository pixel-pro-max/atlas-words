import { useEffect, useMemo, useState } from 'react'
import { db } from '../db'
import { buildPlacementQuestion, pickPlacementWords } from '../lib/placement'
import { markKnown } from '../lib/training'
import { vibrate } from '../lib/feedback'
import type { Word } from '../types'

export function PlacementTest({ onExit }: { onExit: () => void }) {
  const [words, setWords] = useState<Word[] | null>(null)
  const [pool, setPool] = useState<Word[]>([])
  const [index, setIndex] = useState(0)
  const [known, setKnown] = useState<Word[]>([])
  const [feedback, setFeedback] = useState<{ ok: boolean; picked: number } | null>(null)
  const [round, setRound] = useState(0)

  useEffect(() => {
    Promise.all([pickPlacementWords(), db.words.toArray()]).then(([w, all]) => {
      setWords(w)
      setPool(all)
      setIndex(0)
      setFeedback(null)
    })
  }, [round])

  const word = words?.[index]
  const q = useMemo(() => (word && pool.length ? buildPlacementQuestion(word, pool) : null), [word, pool])
  const done = words !== null && index >= words.length

  const answer = (i: number | null) => {
    if (!q || feedback) return
    const ok = i === q.correctIndex
    setFeedback({ ok, picked: i ?? -1 })
    if (ok) {
      vibrate(20)
      void markKnown(q.word.id)
      setKnown((k) => [...k, q.word])
    }
    window.setTimeout(() => {
      setFeedback(null)
      setIndex((x) => x + 1)
    }, ok ? 450 : 1100)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (n >= 1 && n <= 4) answer(n - 1)
      if (e.key === '0' || e.key === 'Escape') answer(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="min-h-full px-5 py-5 max-w-md mx-auto flex flex-col gap-5">
      <header className="flex items-center gap-3">
        <button className="btn btn-paper px-3" onClick={onExit} aria-label="Назад">←</button>
        <div className="flex-1">
          <h1 className="font-display font-black text-xl leading-tight">Стартовый тест</h1>
          {words && !done && <p className="text-xs opacity-70">{index + 1} / {words.length} · знакомые слова не придётся учить</p>}
        </div>
      </header>

      {words === null && <p className="text-center">Загружаю…</p>}

      {q && !done && (
        <section className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-4 relative">
          <p className="text-xs uppercase tracking-widest opacity-60 text-center">Что значит</p>
          <h2 className="font-display font-black text-4xl text-center break-words" lang="en">{q.word.en}</h2>
          <div className="grid grid-cols-2 gap-3">
            {q.options.map((opt, i) => {
              const state =
                feedback && i === q.correctIndex ? ' bg-mint/40' : feedback && i === feedback.picked ? ' bg-coral/40 line-through' : ''
              return (
                <button key={i} className={'btn btn-paper min-h-[60px] leading-tight' + state} onClick={() => answer(i)} disabled={!!feedback}>
                  {feedback && i === q.correctIndex && <span aria-hidden>✓ </span>}
                  {opt}
                </button>
              )
            })}
          </div>
          <button className="btn btn-paper" onClick={() => answer(null)} disabled={!!feedback}>
            Не знаю
          </button>
          {feedback?.ok && (
            <div className="stamp text-mint border-mint border-[5px] rounded-xl px-4 py-1 font-display font-black text-3xl bg-card/80" role="status">
              ЗНАЮ
            </div>
          )}
        </section>
      )}

      {done && (
        <section className="ink-box rounded-2xl bg-card p-6 flex flex-col gap-4">
          <h2 className="font-display font-black text-2xl text-center">Готово</h2>
          <p className="text-center">
            Отмечено как знакомые: <b>{known.length}</b>. Они вернутся на проверку через 60 дней.
          </p>
          {known.length > 0 && (
            <ul className="flex flex-wrap gap-2 justify-center">
              {known.map((w) => (
                <li key={w.id} className="border-2 border-ink rounded-full px-3 py-1 text-sm" lang="en">{w.en}</li>
              ))}
            </ul>
          )}
          {words!.length > 0 && known.length >= words!.length / 2 && (
            <button className="btn btn-sun" onClick={() => setRound((r) => r + 1)}>Ещё 20 слов</button>
          )}
          <button className="btn btn-paper" onClick={onExit}>Готово</button>
        </section>
      )}
    </div>
  )
}
