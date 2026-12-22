import type { Progress } from '../types'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

export const MAX_STEP = 7
/** С этой ступени слово печатают по переводу, а не выбирают из двух */
export const TYPE_FROM_STEP = 4
/** Учебный день начинается в 4 утра: занятие в 00:30 ещё относится к вчерашнему дню */
export const DAY_BOUNDARY_HOUR = 4

/** Через сколько показать слово после верного ответа на ступени i */
export const INTERVALS = [
  10 * MINUTE, // 0 → новое
  1 * HOUR, // 1
  4 * HOUR, // 2
  1 * DAY, // 3 → на следующий день
  3 * DAY, // 4
  7 * DAY, // 5
  21 * DAY, // 6
  60 * DAY, // 7 → выучено
] as const

export const WRONG_DELAY = 10 * MINUTE

/** Начало учебного дня, в который попадает момент t (местное время). */
export function dayStart(t: number): number {
  const d = new Date(t - DAY_BOUNDARY_HOUR * HOUR)
  d.setHours(DAY_BOUNDARY_HOUR, 0, 0, 0)
  return d.getTime()
}

/** Когда показать слово после верного ответа на ступени step. */
export function nextDueAfterCorrect(step: number, now: number): number {
  const interval = INTERVALS[Math.min(step, MAX_STEP)]
  if (interval < DAY) return now + interval
  // Дневные интервалы округляем до начала учебного дня — слово доступно с утра
  const d = new Date(dayStart(now))
  d.setDate(d.getDate() + interval / DAY)
  return d.getTime()
}

export function newProgress(wordId: number, now: number): Progress {
  return { wordId, step: 0, dueAt: now, correct: 0, wrong: 0, firstSeenAt: now }
}

/** Верно: ступень вверх (не выше 7). Ошибка: ступень вниз (не ниже 0) и повтор через 10 минут. */
export function applyAnswer(p: Progress, correct: boolean, now: number): Progress {
  if (correct) {
    return {
      ...p,
      step: Math.min(p.step + 1, MAX_STEP),
      dueAt: nextDueAfterCorrect(p.step, now),
      correct: p.correct + 1,
      lastAnswerAt: now,
    }
  }
  return {
    ...p,
    step: Math.max(p.step - 1, 0),
    dueAt: now + WRONG_DELAY,
    wrong: p.wrong + 1,
    lastAnswerAt: now,
  }
}

/** «Уже знаю»: слово сразу считается выученным, проверка через 60 дней. */
export function markKnownProgress(wordId: number, now: number, existing?: Progress): Progress {
  return {
    ...(existing ?? newProgress(wordId, now)),
    step: MAX_STEP,
    dueAt: nextDueAfterCorrect(MAX_STEP, now),
    known: true,
  }
}

export type CardMode = 'swipe' | 'type'
export function modeForStep(step: number): CardMode {
  return step >= TYPE_FROM_STEP ? 'type' : 'swipe'
}

export type WordLevel = 'egg' | 'chick' | 'fighter' | 'legend'
export function levelForStep(step: number): WordLevel {
  if (step <= 1) return 'egg'
  if (step <= 3) return 'chick'
  if (step <= 5) return 'fighter'
  return 'legend'
}
export const LEVEL_LABEL: Record<WordLevel, string> = {
  egg: 'яйцо',
  chick: 'птенец',
  fighter: 'боец',
  legend: 'легенда',
}

/** Проверка напечатанного слова: регистр и пробелы не важны, одна опечатка в длинном слове прощается. */
export type TypedResult = 'exact' | 'typo' | 'wrong'
export function checkTyped(input: string, answer: string): TypedResult {
  const a = input.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[’`]/g, "'")
  const b = answer.trim().toLowerCase()
  if (a === b) return 'exact'
  if (b.length >= 5 && a.length > 0 && levenshtein(a, b) === 1) return 'typo'
  return 'wrong'
}

export function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = tmp
    }
  }
  return prev[b.length]
}

/** «через 10 мин», «через 3 ч», «завтра»… */
export function formatWait(ms: number): string {
  if (ms <= 0) return 'сейчас'
  const m = Math.ceil(ms / MINUTE)
  if (m < 60) return `через ${m} мин`
  const h = Math.round(ms / HOUR)
  if (h < 24) return `через ${h} ч`
  const d = Math.round(ms / DAY)
  return d === 1 ? 'завтра' : `через ${d} дн`
}
