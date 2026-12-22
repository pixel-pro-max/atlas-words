import { db as defaultDb, type AtlasDB } from '../db'
import type { JournalEntry, Progress, Word } from '../types'
import { applyAnswer, dayStart } from './srs'
import { addXp } from './player'
import { countWords, usesWord } from './wordforms'
import { LESSONS, lessonById } from './grammar'
import { shuffle, type Rng } from './random'
import { dayKey } from './day'

export interface WritingPrompt {
  ru: string
  /** Начало, чтобы не бояться чистого листа */
  starter: string
  /** Правило, которое тут удобно применить */
  lessonId?: number
}

export const PROMPTS: WritingPrompt[] = [
  { ru: 'Что ты ешь на завтрак?', starter: 'For breakfast I usually…', lessonId: 3 },
  { ru: 'Опиши свою комнату или кухню.', starter: 'There is a… in my room.', lessonId: 6 },
  { ru: 'Как ты добираешься до работы или учёбы?', starter: 'Every morning I…', lessonId: 3 },
  { ru: 'Что ты делал вчера вечером?', starter: 'Yesterday evening I…', lessonId: 8 },
  { ru: 'Какие планы на выходные?', starter: 'This weekend I will…', lessonId: 10 },
  { ru: 'Что ты умеешь делать хорошо, а что — нет?', starter: 'I can… but I can\'t…', lessonId: 9 },
  { ru: 'Расскажи о своём друге или коллеге.', starter: 'My friend is…', lessonId: 1 },
  { ru: 'Что происходит вокруг тебя прямо сейчас?', starter: 'Right now I am…', lessonId: 7 },
  { ru: 'Твоё последнее путешествие.', starter: 'Last year we went to…', lessonId: 8 },
  { ru: 'Чего ты не любишь делать?', starter: 'I don\'t like…', lessonId: 4 },
  { ru: 'Опиши свой идеальный рабочий день.', starter: 'My perfect day starts…', lessonId: 3 },
  { ru: 'Что лежит у тебя в холодильнике?', starter: 'There are some…', lessonId: 6 },
  { ru: 'Какая техника есть у тебя дома?', starter: 'I have a… and an…', lessonId: 2 },
  { ru: 'Что ты сделаешь, когда выучишь английский?', starter: 'When I learn English, I will…', lessonId: 10 },
  { ru: 'Напиши сообщение другу: позови его в кафе.', starter: 'Hi! Are you free…', lessonId: 1 },
  { ru: 'Как прошёл твой день?', starter: 'Today I…' },
]

export const MIN_WORDS = 10
export const TASK_WORDS = 3
export const XP_PER_USED = 20
export const XP_PER_BONUS = 5
export const XP_GRAMMAR_BONUS = 15
export const XP_ALL_BONUS = 15

/** Простой генератор по строке: одно и то же задание весь день */
function seeded(seed: string): Rng {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

export interface WritingTask {
  prompt: WritingPrompt
  words: Word[]
  /** Правило для бонуса: из пройденных уроков */
  lessonId: number | null
}

/**
 * Задание дня: 3 уже встреченных слова (сначала те, что реже всего писал и слабее знаешь)
 * и тема. Номер попытки (reroll) даёт другой набор.
 */
export async function buildTask(database: AtlasDB = defaultDb, now = Date.now(), reroll = 0): Promise<WritingTask> {
  const rng = seeded(`${dayKey(now)}#${reroll}`)
  const progress = (await database.progress.toArray()).filter((p) => p.step >= 1 && !p.known)
  const words = new Map((await database.words.bulkGet(progress.map((p) => p.wordId))).filter(Boolean).map((w) => [w!.id, w!]))
  const ranked = shuffle(progress, rng)
    .sort((a, b) => (a.written ?? 0) - (b.written ?? 0) || a.step - b.step)
    .slice(0, 12)
  const picked = shuffle(ranked, rng)
    .slice(0, TASK_WORDS)
    .map((p) => words.get(p.wordId))
    .filter((w): w is Word => !!w)

  const passed = new Set((await database.grammar.toArray()).map((g) => g.lessonId))
  const withRule = PROMPTS.filter((p) => p.lessonId && passed.has(p.lessonId) && lessonById(p.lessonId)?.detect)
  const pool = withRule.length && rng() < 0.7 ? withRule : PROMPTS
  const prompt = pool[Math.floor(rng() * pool.length)]
  const lessonId = prompt.lessonId && passed.has(prompt.lessonId) && lessonById(prompt.lessonId)?.detect ? prompt.lessonId : null
  return { prompt, words: picked, lessonId }
}

export interface Analysis {
  wordCount: number
  used: Word[]
  missing: Word[]
  /** Другие знакомые слова, которые нашлись в тексте */
  bonus: Word[]
  grammarUsed: boolean
  xp: number
  enough: boolean
}

export function analyze(text: string, task: WritingTask, known: Word[]): Analysis {
  const used = task.words.filter((w) => usesWord(text, w.en))
  const missing = task.words.filter((w) => !used.includes(w))
  const taskIds = new Set(task.words.map((w) => w.id))
  const bonus = known.filter((w) => !taskIds.has(w.id) && usesWord(text, w.en)).slice(0, 10)
  const lesson = task.lessonId ? lessonById(task.lessonId) : null
  const grammarUsed = !!lesson?.detect?.test(text)
  const wordCount = countWords(text)
  const enough = wordCount >= MIN_WORDS
  const xp = enough
    ? used.length * XP_PER_USED +
      bonus.length * XP_PER_BONUS +
      (grammarUsed ? XP_GRAMMAR_BONUS : 0) +
      (task.words.length > 0 && missing.length === 0 ? XP_ALL_BONUS : 0)
    : 0
  return { wordCount, used, missing, bonus, grammarUsed, xp, enough }
}

/** Встреченные слова — для поиска бонусных слов в тексте */
export async function knownWords(database: AtlasDB = defaultDb): Promise<Word[]> {
  const ids = (await database.progress.toArray()).map((p) => p.wordId)
  return (await database.words.bulkGet(ids)).filter((w): w is Word => !!w)
}

/**
 * Сохраняет запись. Каждое использованное слово отмечается как «написанное»,
 * а если ему уже пора на повторение — засчитывается как верный ответ: живое употребление лучше любой карточки.
 */
export async function saveEntry(text: string, task: WritingTask, analysis: Analysis, database: AtlasDB = defaultDb, now = Date.now()) {
  return database.transaction('rw', [database.journal, database.progress, database.player], async () => {
    const usedIds = [...analysis.used, ...analysis.bonus].map((w) => w.id)
    const refreshed: number[] = []
    for (const id of usedIds) {
      const p = await database.progress.get(id)
      if (!p) continue
      let next: Progress = { ...p, written: (p.written ?? 0) + 1 }
      if (p.dueAt <= now) {
        next = { ...applyAnswer(p, true, now), written: next.written }
        refreshed.push(id)
      }
      await database.progress.put(next)
    }
    const entry: JournalEntry = {
      createdAt: now,
      prompt: task.prompt.ru,
      text: text.trim(),
      wordIds: task.words.map((w) => w.id),
      usedWordIds: usedIds,
      grammarLessonId: analysis.grammarUsed ? task.lessonId : null,
      xp: analysis.xp,
    }
    const id = await database.journal.add(entry)
    const level = await addXp(database, analysis.xp)
    return { id, refreshed, ...level }
  })
}

export async function entriesToday(database: AtlasDB = defaultDb, now = Date.now()) {
  return database.journal.where('createdAt').aboveOrEqual(dayStart(now)).count()
}

export { LESSONS }
