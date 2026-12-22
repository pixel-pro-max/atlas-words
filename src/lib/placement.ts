import { db as defaultDb, type AtlasDB } from '../db'
import type { Word } from '../types'
import { pickDistractors } from './options'
import { shuffle, type Rng } from './random'

export const PLACEMENT_SIZE = 20
export const PLACEMENT_OPTIONS = 4

/** Слова для стартового теста: ещё не встречавшиеся, от частых к редким. */
export async function pickPlacementWords(database: AtlasDB = defaultDb, count = PLACEMENT_SIZE): Promise<Word[]> {
  const seen = new Set(await database.progress.toCollection().primaryKeys())
  const words = await database.words.orderBy('rank').toArray()
  return words.filter((w) => !w.custom && !seen.has(w.id)).slice(0, count)
}

export interface PlacementQuestion {
  word: Word
  options: string[]
  correctIndex: number
}

/** Вопрос из 4 вариантов: угадать наугад можно лишь в четверти случаев. */
export function buildPlacementQuestion(word: Word, pool: Word[], rng: Rng = Math.random): PlacementQuestion {
  const wrong = pickDistractors(word, pool, PLACEMENT_OPTIONS - 1, rng).map((w) => w.ru)
  const options = shuffle([word.ru, ...wrong], rng)
  return { word, options, correctIndex: options.indexOf(word.ru) }
}
