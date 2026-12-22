import { useCallback, useEffect, useRef, useState } from 'react'
import { vibrate } from '../lib/feedback'

export type Phase = 'ask' | 'correct' | 'wrong-stamp' | 'wrong-back' | 'leaving'

/** Общая последовательность для карточек: штамп, переворот при ошибке, уход. */
export function useCardFlow(onNext: () => void) {
  const [phase, setPhase] = useState<Phase>('ask')
  const [dx, setDx] = useState(0)
  const [wasWrong, setWasWrong] = useState(false)
  const timers = useRef<number[]>([])
  const nextBtnRef = useRef<HTMLButtonElement>(null)

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const showCorrect = useCallback(
    (direction: -1 | 1 = 1) => {
      vibrate(25)
      setPhase('correct')
      setDx(direction * 30)
      later(() => {
        setPhase('leaving')
        setDx(direction * 600)
      }, 520)
      later(onNext, 780)
    },
    [onNext],
  )

  const showWrong = useCallback(() => {
    vibrate([40, 60, 40])
    setWasWrong(true)
    setPhase('wrong-stamp')
    setDx(0)
    later(() => setPhase('wrong-back'), 450)
  }, [])

  const goNext = useCallback(() => {
    if (phase !== 'wrong-back') return
    setPhase('leaving')
    setDx(-600)
    later(onNext, 260)
  }, [phase, onNext])

  /** «Уже знаю»: карточка просто улетает вверх-вправо */
  const skip = useCallback(() => {
    setPhase('leaving')
    setDx(600)
    later(onNext, 260)
  }, [onNext])

  useEffect(() => {
    if (phase === 'wrong-back') nextBtnRef.current?.focus({ preventScroll: true })
  }, [phase])

  const flipped = phase === 'wrong-back' || (phase === 'leaving' && wasWrong)

  return { phase, dx, setDx, flipped, showCorrect, showWrong, goNext, skip, nextBtnRef }
}

/** Таймер на ответ: срабатывает, только пока running. */
export function useAnswerTimer(limitMs: number | undefined, running: boolean, onExpire: () => void) {
  const cb = useRef(onExpire)
  useEffect(() => {
    cb.current = onExpire
  })
  useEffect(() => {
    if (!limitMs || !running) return
    const t = window.setTimeout(() => cb.current(), limitMs)
    return () => clearTimeout(t)
  }, [limitMs, running])
}
