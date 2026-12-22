import type { Word } from '../types'
import { pick, type Rng } from './random'

function normalize(s: string) {
  return s.toLowerCase().replace(/ё/g, 'е').trim()
}

/** Слова, которые нельзя показывать как неверный вариант: тот же перевод или синонимы. */
export function isConfusable(word: Word, other: Word): boolean {
  if (other.id === word.id) return true
  if (normalize(other.ru) === normalize(word.ru)) return true
  if (word.synonyms?.includes(other.en)) return true
  if (other.synonyms?.includes(word.en)) return true
  return false
}

/**
 * Неверный вариант: сначала та же тема и часть речи,
 * если таких нет — та же часть речи в другом месте, потом любое слово.
 */
export function pickDistractor(word: Word, pool: Word[], rng: Rng = Math.random): Word {
  const allowed = pool.filter((w) => !isConfusable(word, w))
  const tiers = [
    allowed.filter((w) => w.islandId === word.islandId && w.partOfSpeech === word.partOfSpeech),
    allowed.filter((w) => w.partOfSpeech === word.partOfSpeech),
    allowed,
  ]
  const tier = tiers.find((t) => t.length > 0)
  if (!tier) throw new Error(`Нет вариантов для «${word.en}»`)
  return pick(tier, rng)
}

export type Side = 'left' | 'right'

export interface CardQuestion {
  word: Word
  left: string
  right: string
  correctSide: Side
}

/** Собирает карточку: верный перевод случайно слева или справа. */
export function buildQuestion(word: Word, pool: Word[], rng: Rng = Math.random): CardQuestion {
  const wrong = pickDistractor(word, pool, rng)
  const correctSide: Side = rng() < 0.5 ? 'left' : 'right'
  return {
    word,
    correctSide,
    left: correctSide === 'left' ? word.ru : wrong.ru,
    right: correctSide === 'right' ? word.ru : wrong.ru,
  }
}

/** Несколько разных неверных вариантов (для стартового теста). */
export function pickDistractors(word: Word, pool: Word[], count: number, rng: Rng = Math.random): Word[] {
  const chosen: Word[] = []
  let rest = pool
  for (let i = 0; i < count; i++) {
    const allowed = rest.filter((w) => !chosen.some((c) => c.id === w.id || isConfusable(c, w)))
    if (!allowed.some((w) => !isConfusable(word, w))) break
    const d = pickDistractor(word, allowed, rng)
    chosen.push(d)
    rest = allowed.filter((w) => w.id !== d.id)
  }
  return chosen
}
