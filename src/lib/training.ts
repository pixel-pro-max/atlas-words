import { db as defaultDb, type AtlasDB } from '../db'
import type { Progress, Word } from '../types'
import { addXp } from './player'
import { updateDay } from './day'
import { applyAnswer, dayStart, markKnownProgress, modeForStep, newProgress, type CardMode } from './srs'

export const XP_PER_CORRECT = 10
export const XP_PER_TYPED = 15
export const SESSION_MAX = 20

export interface SessionItem {
  word: Word
  step: number
  isNew: boolean
  mode: CardMode
}

async function unlockedIslandIds(database: AtlasDB) {
  return (await database.islands.toArray()).filter((i) => i.unlocked).map((i) => i.id)
}

/** Сколько новых слов уже начато в текущий учебный день («Уже знаю» не считается). */
export async function newStartedToday(database: AtlasDB, now: number) {
  const from = dayStart(now)
  return (await database.progress.toArray()).filter((p) => !p.known && (p.firstSeenAt ?? 0) >= from).length
}

/** Новые слова на сегодня: по частоте, из открытых островов, в пределах дневного лимита. */
export async function pickNewWords(database: AtlasDB, now: number): Promise<Word[]> {
  const player = await database.player.get(1)
  const left = Math.max(0, (player?.newPerDay ?? 5) - (await newStartedToday(database, now)))
  if (left === 0) return []
  const seen = new Set(await database.progress.toCollection().primaryKeys())
  const words = await database.words.where('islandId').anyOf(await unlockedIslandIds(database)).sortBy('rank')
  return words.filter((w) => !seen.has(w.id)).slice(0, left)
}

/** Очередь: сначала слова, которым пора на повторение (самые давние вперёд), потом новые. */
export async function loadSession(database: AtlasDB = defaultDb, now = Date.now(), max = SESSION_MAX): Promise<SessionItem[]> {
  const due = await database.progress.where('dueAt').belowOrEqual(now).sortBy('dueAt')
  const dueWords = await database.words.bulkGet(due.map((p) => p.wordId))
  const reviews: SessionItem[] = []
  due.forEach((p, i) => {
    const word = dueWords[i]
    if (word) reviews.push({ word, step: p.step, isNew: false, mode: modeForStep(p.step) })
  })
  const fresh: SessionItem[] = (await pickNewWords(database, now)).map((word) => ({
    word,
    step: 0,
    isNew: true,
    mode: 'swipe',
  }))
  return [...reviews, ...fresh].slice(0, max)
}

/** Записывает ответ: меняет ступень, срок и счётчики, начисляет опыт. */
export async function recordAnswer(
  wordId: number,
  correct: boolean,
  database: AtlasDB = defaultDb,
  now = Date.now(),
  xp = XP_PER_CORRECT,
): Promise<Progress> {
  return database.transaction('rw', [database.progress, database.player, database.days], async () => {
    const before = (await database.progress.get(wordId)) ?? newProgress(wordId, now)
    const after = applyAnswer(before, correct, now)
    await database.progress.put(after)
    if (correct) await addXp(database, xp)
    await updateDay(database, now, (d) => ({ answers: d.answers + 1 }))
    return after
  })
}

export async function markKnown(wordId: number, database: AtlasDB = defaultDb, now = Date.now()) {
  const existing = await database.progress.get(wordId)
  await database.progress.put(markKnownProgress(wordId, now, existing))
}

export async function fixTranslation(wordId: number, ru: string, database: AtlasDB = defaultDb) {
  const clean = ru.trim()
  if (clean) await database.words.update(wordId, { ru: clean })
}

export interface Overview {
  dueNow: number
  newLeftToday: number
  nextDueAt: number | null
  seen: number
  learned: number
}

export async function getOverview(database: AtlasDB = defaultDb, now = Date.now()): Promise<Overview> {
  const all = await database.progress.toArray()
  const dueNow = all.filter((p) => p.dueAt <= now).length
  const future = all.filter((p) => p.dueAt > now).map((p) => p.dueAt)
  return {
    dueNow,
    newLeftToday: (await pickNewWords(database, now)).length,
    nextDueAt: future.length ? Math.min(...future) : null,
    seen: all.length,
    learned: all.filter((p) => p.step >= 7).length,
  }
}
