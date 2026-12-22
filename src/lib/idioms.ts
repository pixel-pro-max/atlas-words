import { db as defaultDb, type AtlasDB } from '../db'
import rawIdioms from '../data/idioms.json'
import { pick, type Rng } from './random'

export interface Idiom {
  id: number
  en: string
  ru: string
  example: string
}

export const IDIOMS: Idiom[] = rawIdioms
/** Шанс найти идиому за верный ответ на тренировке */
export const IDIOM_DROP_CHANCE = 0.03

/** Выдаёт случайную ещё не найденную идиому (или null, если найдены все). */
export async function grantIdiom(database: AtlasDB = defaultDb, rng: Rng = Math.random, now = Date.now()): Promise<Idiom | null> {
  const found = new Set(await database.found.toCollection().primaryKeys())
  const left = IDIOMS.filter((i) => !found.has(i.id))
  if (!left.length) return null
  const idiom = pick(left, rng)
  await database.found.put({ idiomId: idiom.id, foundAt: now })
  return idiom
}

/** Редкая находка: с небольшой вероятностью выдаёт идиому. */
export async function maybeDropIdiom(database: AtlasDB = defaultDb, rng: Rng = Math.random, chance = IDIOM_DROP_CHANCE) {
  if (rng() >= chance) return null
  return grantIdiom(database, rng)
}
