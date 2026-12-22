import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { analyze, buildTask, knownWords, MIN_WORDS, saveEntry, XP_ALL_BONUS, XP_GRAMMAR_BONUS, XP_PER_BONUS, XP_PER_USED, type WritingTask } from '../lib/journal'
import { lessonById } from '../lib/grammar'
import { usesWord } from '../lib/wordforms'
import { vibrate } from '../lib/feedback'
import { LevelToast } from '../components/LevelToast'
import { Stamp } from '../components/CardParts'
import type { JournalEntry, Word } from '../types'

const DRAFT_KEY = 'atlas-journal-draft'

/** Дневник экспедиции: задание дня и все прошлые записи. */
export function Journal({ onWrite, onTrain }: { onWrite: () => void; onTrain: () => void }) {
  const [reroll, setReroll] = useState(() => Number(sessionStorage.getItem('atlas-reroll') ?? 0))
  const task = useLiveQuery(() => buildTask(undefined, Date.now(), reroll), [reroll])
  const entries = useLiveQuery(() => db.journal.orderBy('createdAt').reverse().toArray(), [], [])
  const words = useLiveQuery(async () => {
    const ids = [...new Set(entries.flatMap((e) => e.usedWordIds))]
    return new Map((await db.words.bulkGet(ids)).filter((w): w is Word => !!w).map((w) => [w.id, w]))
  }, [entries])
  const lesson = task?.lessonId ? lessonById(task.lessonId) : null
  const today = new Date()
  const wroteToday = entries.some((e) => new Date(e.createdAt).toDateString() === today.toDateString())

  return (
    <div className="min-h-full px-5 py-8 max-w-md mx-auto flex flex-col gap-6 pb-28">
      <header>
        <p className="text-xs uppercase tracking-[0.3em] opacity-60">Дневник экспедиции</p>
        <h1 className="font-display font-black text-3xl leading-none mt-1">Пиши сам</h1>
        <p className="mt-2 opacity-75">Слово по-настоящему твоё, когда ты сам им что-то сказал.</p>
      </header>

      {task && (
        <section className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-3 -rotate-[0.5deg]">
          <p className="text-xs uppercase tracking-widest opacity-60">{wroteToday ? 'Ещё запись — по желанию' : 'Запись дня'}</p>
          <p className="font-display font-black text-xl leading-tight">{task.prompt.ru}</p>
          {task.words.length > 0 ? (
            <>
              <p className="text-sm opacity-75">Используй эти слова (в любой форме: cook → cooks, cooked):</p>
              <ul className="flex flex-wrap gap-2">
                {task.words.map((w) => (
                  <li key={w.id} className="border-2 border-ink rounded-lg px-2.5 py-1 bg-sun/50">
                    <b lang="en" className="font-display">{w.en}</b> <span className="text-sm">— {w.ru}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm">
              Пока нет выученных слов. Пройди пару тренировок — и они появятся здесь. А писать можно и сейчас.
            </p>
          )}
          {lesson && (
            <p className="text-sm">
              Бонус: примени правило <b lang="en">{lesson.title}</b>
            </p>
          )}
          <div className="flex gap-2 mt-1">
            <button className="btn btn-sun flex-1 text-lg font-display font-black" onClick={onWrite}>
              Писать ✎
            </button>
            {task.words.length > 0 && (
              <button
                className="btn btn-paper"
                onClick={() => {
                  sessionStorage.setItem('atlas-reroll', String(reroll + 1))
                  setReroll(reroll + 1)
                  localStorage.removeItem(DRAFT_KEY)
                }}
                aria-label="Другие слова"
              >
                ↻ Другие
              </button>
            )}
          </div>
          {task.words.length === 0 && (
            <button className="btn btn-paper" onClick={onTrain}>К тренировке</button>
          )}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-display font-black text-lg">Записи · {entries.length}</h2>
        {entries.length === 0 && <p className="opacity-70">Здесь будут твои тексты. Через месяц будет приятно перечитать первые.</p>}
        {entries.map((e) => (
          <EntryCard key={e.id} entry={e} words={words} />
        ))}
      </section>
    </div>
  )
}

function EntryCard({ entry, words }: { entry: JournalEntry; words?: Map<number, Word> }) {
  const used = entry.usedWordIds.map((id) => words?.get(id)).filter((w): w is Word => !!w)
  return (
    <article className="ink-box rounded-xl bg-card p-4 flex flex-col gap-2">
      <div className="flex justify-between gap-2 text-xs opacity-70">
        <span>{new Date(entry.createdAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' })}</span>
        <span className="font-semibold">+{entry.xp} XP</span>
      </div>
      <p className="text-sm opacity-70">{entry.prompt}</p>
      <p lang="en" className="leading-relaxed whitespace-pre-wrap">
        <Highlighted text={entry.text} words={used} />
      </p>
    </article>
  )
}

/** Подсвечивает в тексте использованные слова. */
export function Highlighted({ text, words }: { text: string; words: Word[] }) {
  const parts = text.split(/([A-Za-z’']+)/)
  return (
    <>
      {parts.map((p, i) =>
        /[A-Za-z]/.test(p) && words.some((w) => !w.en.includes(' ') && usesWord(p, w.en)) ? (
          <mark key={i} className="bg-mint/35 rounded px-0.5 text-ink">{p}</mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

/** Экран письма: живая проверка слов, бонусы и награда. */
export function JournalWriter({ onExit }: { onExit: () => void }) {
  const reroll = Number(sessionStorage.getItem('atlas-reroll') ?? 0)
  const [task, setTask] = useState<WritingTask | null>(null)
  const [known, setKnown] = useState<Word[]>([])
  const [text, setText] = useState(() => localStorage.getItem(DRAFT_KEY) ?? '')
  const [hint, setHint] = useState<number | null>(null)
  const [saved, setSaved] = useState<null | { xp: number; refreshed: number; used: number; bonus: number; grammar: boolean; all: boolean }>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    void Promise.all([buildTask(undefined, Date.now(), reroll), knownWords()]).then(([t, k]) => {
      setTask(t)
      setKnown(k)
    })
  }, [reroll])
  useEffect(() => {
    if (!saved) localStorage.setItem(DRAFT_KEY, text)
  }, [text, saved])

  const a = useMemo(() => (task ? analyze(text, task, known) : null), [text, task, known])
  const lesson = task?.lessonId ? lessonById(task.lessonId) : null

  const submit = async () => {
    if (!task || !a?.enough) return
    const r = await saveEntry(text, task, a)
    localStorage.removeItem(DRAFT_KEY)
    vibrate([20, 40, 20])
    setSaved({ xp: a.xp, refreshed: r.refreshed.length, used: a.used.length, bonus: a.bonus.length, grammar: a.grammarUsed, all: task.words.length > 0 && a.missing.length === 0 })
  }

  if (saved)
    return (
      <div className="min-h-full px-5 py-8 max-w-md mx-auto flex flex-col gap-5">
        <LevelToast />
        <div className="relative ink-box rounded-2xl bg-card p-6 flex flex-col gap-3 min-h-[260px]">
          <p className="text-xs uppercase tracking-widest opacity-60">Запись в дневнике</p>
          <p lang="en" className="leading-relaxed whitespace-pre-wrap opacity-80">
            <Highlighted text={text} words={[...(a?.used ?? []), ...(a?.bonus ?? [])]} />
          </p>
          <Stamp color="mint" text="ЗАПИСАНО" />
        </div>
        <div className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-1.5">
          <p className="font-display font-black text-3xl text-center mb-2">+{saved.xp} XP</p>
          {saved.used > 0 && <Row label={`Слова задания: ${saved.used}`} xp={saved.used * XP_PER_USED} />}
          {saved.bonus > 0 && <Row label={`Ещё знакомые слова: ${saved.bonus}`} xp={saved.bonus * XP_PER_BONUS} />}
          {saved.all && <Row label="Все слова задания" xp={XP_ALL_BONUS} />}
          {saved.grammar && <Row label="Правило применено" xp={XP_GRAMMAR_BONUS} />}
          {saved.refreshed > 0 && (
            <p className="text-sm mt-2">
              Освежено слов: <b>{saved.refreshed}</b> — их повторение засчитано, они ушли на ступень выше.
            </p>
          )}
        </div>
        <button className="btn btn-sun text-lg font-display font-black" onClick={onExit}>В дневник</button>
      </div>
    )

  return (
    <div className="min-h-full px-5 py-5 max-w-md mx-auto flex flex-col gap-4">
      <LevelToast />
      <header className="flex items-center gap-3">
        <button className="btn btn-paper px-3" onClick={onExit} aria-label="Назад">←</button>
        <p className="flex-1 font-display font-bold leading-tight">{task?.prompt.ru ?? '…'}</p>
      </header>

      {task && (
        <ul className="flex flex-wrap gap-2" aria-label="Слова задания">
          {task.words.map((w) => {
            const ok = a?.used.includes(w)
            return (
              <li key={w.id}>
                <button
                  className={'border-2 border-ink rounded-lg px-2.5 py-1 min-h-[44px] text-left transition-colors ' + (ok ? 'bg-mint/60' : 'bg-card')}
                  onClick={() => setHint(hint === w.id ? null : w.id)}
                  aria-label={`${w.en} — ${w.ru}${ok ? ', использовано' : ''}`}
                >
                  <b lang="en" className="font-display">{ok ? '✓ ' : ''}{w.en}</b> <span className="text-sm">— {w.ru}</span>
                </button>
              </li>
            )
          })}
          {lesson && (
            <li className={'border-2 border-dashed border-ink rounded-lg px-2.5 py-1 min-h-[44px] flex items-center text-sm ' + (a?.grammarUsed ? 'bg-mint/60 border-solid' : '')}>
              {a?.grammarUsed ? '✓ ' : '+ '}
              <span lang="en" className="ml-1 font-semibold">{lesson.title}</span>
            </li>
          )}
        </ul>
      )}
      {hint !== null && task && (
        <p className="text-sm rounded-lg border-2 border-dashed border-ink/50 p-2" lang="en">
          Пример: {task.words.find((w) => w.id === hint)?.example}
        </p>
      )}

      <textarea
        ref={area}
        className="w-full min-h-[220px] rounded-2xl border-2 border-ink shadow-hard bg-card p-4 text-lg leading-relaxed"
        style={{ backgroundImage: 'repeating-linear-gradient(transparent 0 31px, rgba(23,34,79,.12) 31px 32px)', backgroundAttachment: 'local', lineHeight: '32px' }}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={task?.prompt.starter}
        lang="en"
        spellCheck
        autoCapitalize="sentences"
        aria-label="Твой текст на английском"
      />

      <div className="flex items-center justify-between gap-2 text-sm">
        <span className={a && a.enough ? 'font-semibold' : 'opacity-70'}>
          слов: {a?.wordCount ?? 0} / {MIN_WORDS}
        </span>
        {!text.trim() && task && (
          <button className="underline min-h-[44px]" onClick={() => { setText(task.prompt.starter.replace('…', ' ')); area.current?.focus() }}>
            Подставить начало
          </button>
        )}
        {a && a.bonus.length > 0 && <span className="opacity-80">ещё знакомые: {a.bonus.map((w) => w.en).join(', ')}</span>}
      </div>

      <button className="btn btn-sun text-lg font-display font-black disabled:opacity-50" disabled={!a?.enough} onClick={submit}>
        {a?.enough ? `Записать · +${a.xp} XP` : `Ещё ${MIN_WORDS - (a?.wordCount ?? 0)} слов`}
      </button>
      <p className="text-xs opacity-60 text-center">
        Совет: пиши простыми фразами. Ошибки — не страшно, главное — использовать слова. Браузер подчеркнёт опечатки.
      </p>
    </div>
  )
}

function Row({ label, xp }: { label: string; xp: number }) {
  return (
    <p className="flex justify-between border-b border-dashed border-ink/30 py-1">
      <span>{label}</span>
      <b>+{xp}</b>
    </p>
  )
}
