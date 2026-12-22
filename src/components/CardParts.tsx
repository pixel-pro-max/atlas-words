import { forwardRef, useState } from 'react'
import type { Word } from '../types'
import { LEVEL_LABEL, levelForStep } from '../lib/srs'

export const POS_LABEL: Record<string, string> = {
  noun: 'сущ.',
  verb: 'глаг.',
  adj: 'прил.',
  adv: 'нареч.',
  other: '',
}

export function PostcardHeader({ islandName, step, isNew }: { islandName?: string; step?: number; isNew?: boolean }) {
  return (
    <div className="flex items-start justify-between">
      <div className="text-xs uppercase tracking-widest opacity-60 leading-relaxed">
        {isNew ? 'Новое слово' : 'Открытка'}
        <br />
        {islandName ? `остров «${islandName}»` : ''}
        {step !== undefined && !isNew && (
          <>
            <br />
            {LEVEL_LABEL[levelForStep(step)]} · ступень {step}
          </>
        )}
      </div>
      <div className="w-12 h-14 border-2 border-ink border-dashed rounded-sm p-1 rotate-3 shrink-0">
        <div className="w-full h-full bg-sun flex items-center justify-center font-display font-black text-sm">EN</div>
      </div>
    </div>
  )
}

export function Stamp({ color, text }: { color: 'mint' | 'coral'; text: string }) {
  const c = color === 'mint' ? 'text-mint border-mint' : 'text-coral border-coral'
  return (
    <div
      className={`stamp ${c} border-[5px] rounded-xl px-4 py-1.5 font-display font-black text-4xl sm:text-5xl tracking-wider bg-card/70`}
      role="status"
    >
      {text}
    </div>
  )
}

interface ErrorBackProps {
  word: Word
  active: boolean
  onNext: () => void
  onFixTranslation?: (ru: string) => void
  /** Что напечатал пользователь, если это была карточка с вводом */
  typed?: string
}

/** Обратная сторона карточки после ошибки: «Не угадал», слово, перевод, пример. */
export const ErrorBack = forwardRef<HTMLButtonElement, ErrorBackProps>(function ErrorBack(
  { word, active, onNext, onFixTranslation, typed },
  ref,
) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(word.ru)
  const [ru, setRu] = useState(word.ru)

  const save = () => {
    const v = draft.trim()
    if (v && onFixTranslation) {
      onFixTranslation(v)
      setRu(v)
    }
    setEditing(false)
  }

  return (
    <div
      className="face face-back bg-card rounded-2xl border-2 border-ink shadow-hard-lg p-5 flex flex-col overflow-hidden"
      aria-hidden={!active}
    >
      <div className="flex items-center justify-between">
        <span className="inline-block bg-coral text-ink font-display font-black px-3 py-1 rounded-md border-2 border-ink -rotate-2">
          Не угадал
        </span>
        <span className="text-sm opacity-60">✗ ошибка</span>
      </div>
      <div className="flex-1 flex flex-col justify-center gap-3 text-center">
        {typed !== undefined && (
          <p className="text-sm opacity-70">
            ты написал: <s lang="en">{typed || '—'}</s>
          </p>
        )}
        <p className="font-display font-black text-3xl sm:text-4xl break-words" lang="en">{word.en}</p>
        {editing ? (
          <div className="flex gap-2">
            <input
              className="flex-1 min-w-0 min-h-[44px] rounded-lg border-2 border-ink bg-white px-3 text-lg"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Enter') save()
              }}
              aria-label="Новый перевод"
              autoFocus
            />
            <button type="button" className="btn btn-sun px-3" onClick={save}>OK</button>
          </div>
        ) : (
          <p className="text-2xl font-semibold">
            <span className="opacity-50">=</span> {ru}
          </p>
        )}
        <p className="italic opacity-80 text-base leading-snug px-2" lang="en">«{word.example}»</p>
        {onFixTranslation && !editing && (
          <button
            type="button"
            className="self-center text-sm underline underline-offset-4 opacity-70 min-h-[44px] px-2"
            onClick={() => setEditing(true)}
            tabIndex={active ? 0 : -1}
          >
            Исправить перевод
          </button>
        )}
      </div>
      <button ref={ref} type="button" className="btn btn-sun w-full text-lg" onClick={onNext} disabled={!active} tabIndex={active ? 0 : -1}>
        Дальше
      </button>
    </div>
  )
})

/** Полоска времени: сжимается за limitMs, замирает после ответа. */
export function TimerBar({ limitMs, running }: { limitMs: number; running: boolean }) {
  return (
    <div className="h-3 rounded-full border-2 border-ink bg-white overflow-hidden mb-2" role="timer" aria-label={`На ответ ${limitMs / 1000} секунд`}>
      <div
        className="timer-bar h-full bg-coral origin-left"
        style={{ ['--timer-ms' as string]: `${limitMs}ms`, animationPlayState: running ? 'running' : 'paused' }}
      />
    </div>
  )
}
