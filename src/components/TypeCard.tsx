import { useEffect, useRef, useState } from 'react'
import type { Word } from '../types'
import { checkTyped } from '../lib/srs'
import { ErrorBack, POS_LABEL, PostcardHeader, Stamp, TimerBar } from './CardParts'
import { useAnswerTimer, useCardFlow } from './useCardFlow'

interface Props {
  word: Word
  islandName?: string
  step?: number
  xpGain?: number
  onAnswer: (correct: boolean) => void
  onNext: () => void
  onFixTranslation?: (ru: string) => void
  timeLimitMs?: number
  compact?: boolean
}

/** Карточка с вводом: показан русский перевод, нужно напечатать английское слово. */
export function TypeCard({ word, islandName, step, xpGain = 15, onAnswer, onNext, onFixTranslation, timeLimitMs, compact }: Props) {
  const flow = useCardFlow(onNext)
  const { phase, dx, flipped } = flow
  const [value, setValue] = useState('')
  const [typo, setTypo] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
  }, [])

  // Enter на обороте — «Дальше»
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'wrong-back' && e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        flow.goNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, flow])

  useAnswerTimer(timeLimitMs, phase === 'ask', () => submit(true))

  const submit = (giveUp = false) => {
    if (phase !== 'ask') return
    if (!giveUp && !value.trim()) return
    const result = giveUp ? 'wrong' : checkTyped(value, word.en)
    const ok = result !== 'wrong'
    inputRef.current?.blur()
    onAnswer(ok)
    if (ok) {
      setTypo(result === 'typo')
      flow.showCorrect(1)
    } else {
      flow.showWrong()
    }
  }

  return (
    <div className="relative w-full max-w-sm mx-auto" data-testid="type-card">
      <div
        className="flip-scene"
        style={{
          transform: `translateX(${dx}px) rotate(${dx / 25}deg)`,
          transition: 'transform 250ms cubic-bezier(.2,.8,.3,1), opacity 250ms',
          opacity: phase === 'leaving' ? 0 : 1,
        }}
      >
        <div className={'flip-inner ' + (compact ? 'h-[330px]' : 'h-[440px]') + (flipped ? ' flipped' : '')}>
          <form
            className={
              'face face-front bg-card rounded-2xl border-2 border-ink shadow-hard-lg p-5 flex flex-col overflow-hidden' +
              (phase === 'correct' ? ' flash-mint' : '')
            }
            aria-hidden={flipped}
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            {timeLimitMs && <TimerBar limitMs={timeLimitMs} running={phase === 'ask'} />}
            {!compact && <PostcardHeader islandName={islandName} step={step} />}
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2">
              <p className="text-xs uppercase tracking-widest opacity-60">Напиши по-английски</p>
              <h2 className="font-display font-black text-3xl sm:text-4xl break-words leading-tight">{word.ru}</h2>
              {POS_LABEL[word.partOfSpeech] && <span className="text-sm opacity-60">{POS_LABEL[word.partOfSpeech]}</span>}
              <p className="text-sm opacity-60 mt-1" aria-label="Подсказка">
                {word.en[0]}
                {'·'.repeat(Math.max(0, word.en.length - 1))} ({word.en.length})
              </p>
            </div>
            <div className="border-t-2 border-dashed border-ink/40 pt-4 flex flex-col gap-3">
              <input
                ref={inputRef}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full min-h-[52px] rounded-xl border-2 border-ink bg-white px-4 text-xl font-display font-bold text-center"
                lang="en"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="done"
                aria-label="Английское слово"
                disabled={phase !== 'ask'}
              />
              <div className="flex gap-3">
                <button type="button" className="btn btn-paper flex-1" onClick={() => submit(true)} disabled={phase !== 'ask'}>
                  Не помню
                </button>
                <button type="submit" className="btn btn-sun flex-1" disabled={phase !== 'ask' || !value.trim()}>
                  Проверить
                </button>
              </div>
            </div>

            {phase === 'correct' && (
              <>
                <Stamp color="mint" text="ЕСТЬ!" />
                <span className="xp-float absolute top-16 right-6 font-display font-black text-2xl text-ink">+{xpGain}</span>
                {typo && (
                  <p className="absolute left-0 right-0 bottom-32 text-center text-sm" role="note">
                    Почти! Правильно: <b lang="en">{word.en}</b>
                  </p>
                )}
              </>
            )}
            {phase === 'wrong-stamp' && <Stamp color="coral" text="МИМО" />}
          </form>

          <ErrorBack
            ref={flow.nextBtnRef}
            word={word}
            active={phase === 'wrong-back'}
            onNext={flow.goNext}
            onFixTranslation={onFixTranslation}
            typed={value.trim()}
          />
        </div>
      </div>
      {!compact && <p className="text-center text-sm opacity-60 mt-5">Регистр не важен, одна опечатка в длинном слове прощается</p>}
    </div>
  )
}
