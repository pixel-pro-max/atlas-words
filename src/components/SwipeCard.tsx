import { useCallback, useEffect, useRef, useState } from 'react'
import type { CardQuestion, Side } from '../lib/options'
import { ErrorBack, POS_LABEL, PostcardHeader, Stamp, TimerBar } from './CardParts'
import { useAnswerTimer, useCardFlow } from './useCardFlow'

const SWIPE_THRESHOLD = 90
const DRAG_START = 8

interface Props {
  question: CardQuestion
  islandName?: string
  step?: number
  isNew?: boolean
  xpGain?: number
  /** Вызывается сразу после выбора стороны */
  onAnswer: (correct: boolean) => void
  /** Карточка ушла, можно показывать следующую */
  onNext: () => void
  /** Кнопка «Уже знаю» (только для новых слов) */
  onKnown?: () => void
  onFixTranslation?: (ru: string) => void
  /** Ограничение времени на ответ (бой) */
  timeLimitMs?: number
  /** Компактная карточка для экрана боя */
  compact?: boolean
}

export function SwipeCard({
  question, islandName, step, isNew, xpGain = 10, onAnswer, onNext, onKnown, onFixTranslation, timeLimitMs, compact,
}: Props) {
  const { word, left, right, correctSide } = question
  const flow = useCardFlow(onNext)
  const { phase, dx, setDx, flipped } = flow
  const [chosen, setChosen] = useState<Side | null>(null)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ startX: number; startY: number; id: number; active: boolean } | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  const choose = useCallback(
    (side: Side) => {
      if (phase !== 'ask') return
      const ok = side === correctSide
      setChosen(side)
      onAnswer(ok)
      if (ok) flow.showCorrect(side === 'left' ? -1 : 1)
      else flow.showWrong()
    },
    [phase, correctSide, onAnswer, flow],
  )

  useAnswerTimer(timeLimitMs, phase === 'ask', () => {
    onAnswer(false)
    flow.showWrong()
  })

  const known = useCallback(() => {
    if (phase !== 'ask' || !onKnown) return
    onKnown()
    flow.skip()
  }, [phase, onKnown, flow])

  // Клавиатура: стрелки — выбор, Enter/пробел — «Дальше»
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (phase === 'ask' && e.key === 'ArrowLeft') { e.preventDefault(); choose('left') }
      else if (phase === 'ask' && e.key === 'ArrowRight') { e.preventDefault(); choose('right') }
      else if (phase === 'wrong-back' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flow.goNext() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, choose, flow])

  const onPointerDown = (e: React.PointerEvent) => {
    if (phase !== 'ask') return
    drag.current = { startX: e.clientX, startY: e.clientY, id: e.pointerId, active: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const mx = e.clientX - d.startX
    const my = e.clientY - d.startY
    if (!d.active) {
      if (Math.abs(mx) < DRAG_START || Math.abs(mx) < Math.abs(my)) return
      d.active = true
      setDragging(true)
      cardRef.current?.setPointerCapture(e.pointerId)
    }
    setDx(mx)
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || !d.active) return
    setDragging(false)
    const mx = e.clientX - d.startX
    if (mx <= -SWIPE_THRESHOLD) choose('left')
    else if (mx >= SWIPE_THRESHOLD) choose('right')
    else setDx(0)
  }

  const lean: Side | null = phase === 'ask' && Math.abs(dx) > 24 ? (dx < 0 ? 'left' : 'right') : null
  const rotate = phase === 'leaving' ? dx / 25 : dx / 18

  const optionClass = (side: Side) => {
    const base =
      'btn btn-paper flex-1 text-base sm:text-lg leading-tight px-2 py-3 min-h-[64px] flex items-center justify-center gap-1 text-center'
    const active = lean === side ? ' scale-105 -translate-y-1' : ''
    const picked = chosen === side ? ' ring-4 ring-ink/20' : ''
    return base + active + picked
  }

  return (
    <div className="relative w-full max-w-sm mx-auto select-none" data-testid="swipe-card">
      <div
        ref={cardRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="flip-scene touch-pan-y"
        style={{
          transform: `translateX(${dx}px) rotate(${rotate}deg)`,
          transition: dragging ? 'none' : 'transform 250ms cubic-bezier(.2,.8,.3,1), opacity 250ms',
          opacity: phase === 'leaving' ? 0 : 1,
        }}
      >
        <div className={'flip-inner ' + (compact ? 'h-[330px]' : 'h-[440px]') + (flipped ? ' flipped' : '')}>
          <div
            className={
              'face face-front bg-card rounded-2xl border-2 border-ink shadow-hard-lg p-5 flex flex-col overflow-hidden' +
              (phase === 'correct' ? ' flash-mint' : '')
            }
            aria-hidden={flipped}
          >
            {timeLimitMs && <TimerBar limitMs={timeLimitMs} running={phase === 'ask'} />}
            {!compact && <PostcardHeader islandName={islandName} step={step} isNew={isNew} />}
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2">
              <h2 className={'font-display font-black break-words leading-tight ' + (compact ? 'text-3xl' : 'text-4xl sm:text-5xl')} lang="en">
                {word.en}
              </h2>
              {POS_LABEL[word.partOfSpeech] && <span className="text-sm opacity-60">{POS_LABEL[word.partOfSpeech]}</span>}
              {onKnown && (
                <button
                  type="button"
                  className="mt-3 text-sm underline underline-offset-4 opacity-70 min-h-[44px] px-3"
                  onClick={known}
                  disabled={phase !== 'ask'}
                >
                  Уже знаю
                </button>
              )}
            </div>
            <div className="border-t-2 border-dashed border-ink/40 pt-4 flex gap-3">
              <button type="button" className={optionClass('left')} onClick={() => choose('left')} disabled={phase !== 'ask'}>
                <span aria-hidden className="opacity-50">←</span>
                <span>{left}</span>
              </button>
              <button type="button" className={optionClass('right')} onClick={() => choose('right')} disabled={phase !== 'ask'}>
                <span>{right}</span>
                <span aria-hidden className="opacity-50">→</span>
              </button>
            </div>

            {phase === 'correct' && (
              <>
                <Stamp color="mint" text="ЕСТЬ!" />
                <span className="xp-float absolute top-16 right-6 font-display font-black text-2xl text-ink">+{xpGain}</span>
              </>
            )}
            {phase === 'wrong-stamp' && <Stamp color="coral" text="МИМО" />}
          </div>

          <ErrorBack
            ref={flow.nextBtnRef}
            word={word}
            active={phase === 'wrong-back'}
            onNext={flow.goNext}
            onFixTranslation={onFixTranslation}
          />
        </div>
      </div>
      {!compact && <p className="text-center text-sm opacity-60 mt-5">Свайпни в сторону верного перевода · на компьютере стрелки ← →</p>}
    </div>
  )
}
