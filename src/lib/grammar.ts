import { db as defaultDb, type AtlasDB } from '../db'
import raw from '../data/grammar.json'
import type { GrammarProgress } from '../types'
import { shuffle, type Rng } from './random'
import { dayStart, DAY } from './srs'
import { addXp } from './player'
import { updateDay } from './day'

export type ExerciseType = 'choice' | 'type' | 'order'

export interface Exercise {
  id: string
  lessonId: number
  type: ExerciseType
  /** Предложение с пропуском ___ (для choice/type) */
  q?: string
  ru?: string
  options?: string[]
  /** Правильные ответы: для choice — один, для type — варианты, для order — предложение и альтернативы */
  answers: string[]
  /** Плитки для order */
  tiles?: string[]
  why: string
}

export interface Lesson {
  id: number
  title: string
  short: string
  theory: string[]
  examples: { en: string; ru: string }[]
  /** Регулярка: видно ли правило в свободном тексте (для бонуса в дневнике) */
  detect: RegExp | null
  exercises: Exercise[]
}

interface RawExercise {
  type: ExerciseType
  q?: string
  ru?: string
  options?: string[]
  answer: string | string[]
  alt?: string[]
  tiles?: string[]
  why: string
}
interface RawLesson extends Omit<Lesson, 'exercises' | 'detect'> {
  detect: string | null
  exercises: RawExercise[]
}

/** Плитки для «собери предложение»: слова без знаков, с маленькой буквы (кроме I). */
export function tilesFor(sentence: string): string[] {
  return sentence
    .replace(/[.,!?]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i === 0 && w !== 'I' && !/^I'/.test(w) ? w[0].toLowerCase() + w.slice(1) : w))
}

export const LESSONS: Lesson[] = (raw as RawLesson[]).map((l) => ({
  ...l,
  detect: l.detect ? new RegExp(l.detect, 'i') : null,
  exercises: l.exercises.map((e, i) => {
    const answers = Array.isArray(e.answer) ? e.answer : [e.answer, ...(e.alt ?? [])]
    return {
      id: `${l.id}-${i + 1}`,
      lessonId: l.id,
      type: e.type,
      q: e.q,
      ru: e.ru,
      options: e.options,
      answers,
      tiles: e.type === 'order' ? (e.tiles ?? tilesFor(answers[0])) : undefined,
      why: e.why,
    }
  }),
}))

export const lessonById = (id: number) => LESSONS.find((l) => l.id === id)

// ---------- Проверка ответа ----------

export function normalizeAnswer(s: string) {
  return s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[.,!?]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function checkExercise(ex: Exercise, given: string): boolean {
  const g = normalizeAnswer(given)
  return ex.answers.some((a) => normalizeAnswer(a) === g)
}

// ---------- Прогресс по урокам ----------

/** Повторение правила: через 1, 3, 7, 14, 30, 60 дней */
export const GRAMMAR_INTERVAL_DAYS = [1, 3, 7, 14, 30, 60]

function dueAfterDays(days: number, now: number) {
  const d = new Date(dayStart(now))
  d.setDate(d.getDate() + days)
  return d.getTime()
}

export function starsFor(mistakes: number) {
  return mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1
}

export type LessonState = 'locked' | 'open' | 'done' | 'review'

export function lessonStates(progress: GrammarProgress[], now = Date.now()): Map<number, LessonState> {
  const map = new Map(progress.map((p) => [p.lessonId, p]))
  const states = new Map<number, LessonState>()
  LESSONS.forEach((l, i) => {
    const p = map.get(l.id)
    if (p) states.set(l.id, p.dueAt <= now ? 'review' : 'done')
    else if (i === 0 || map.has(LESSONS[i - 1].id)) states.set(l.id, 'open')
    else states.set(l.id, 'locked')
  })
  return states
}

export const XP_GRAMMAR_CORRECT = 5
export const XP_LESSON_DONE = 30
export const XP_REVIEW_DONE = 20

/** Урок пройден: звёзды (лучшие сохраняются), первое повторение — завтра. */
export async function completeLesson(lessonId: number, mistakes: number, database: AtlasDB = defaultDb, now = Date.now()) {
  return database.transaction('rw', [database.grammar, database.player, database.days], async () => {
    const prev = await database.grammar.get(lessonId)
    const stars = starsFor(mistakes)
    const next: GrammarProgress = prev
      ? { ...prev, stars: Math.max(prev.stars, stars), completions: prev.completions + 1, lastAt: now }
      : { lessonId, stars, step: 0, dueAt: dueAfterDays(GRAMMAR_INTERVAL_DAYS[0], now), completions: 1, lastAt: now }
    await database.grammar.put(next)
    await addXp(database, XP_LESSON_DONE)
    await updateDay(database, now, (d) => ({ grammarSessions: d.grammarSessions + 1 }))
    return { stars, best: next.stars, first: !prev }
  })
}

/** Уроки, которым пора на повторение */
export async function dueLessons(database: AtlasDB = defaultDb, now = Date.now()) {
  return (await database.grammar.where('dueAt').belowOrEqual(now).sortBy('dueAt')).map((p) => p.lessonId)
}

/** Разминка: по 3 случайных упражнения из каждого урока, которому пора (до 4 уроков). */
export function buildReview(lessonIds: number[], rng: Rng = Math.random, perLesson = 3): Exercise[] {
  const picked = lessonIds.slice(0, 4).flatMap((id) => shuffle(lessonById(id)?.exercises ?? [], rng).slice(0, perLesson))
  return shuffle(picked, rng)
}

/** Итог разминки: правило без ошибок (или с одной) уходит дальше по ступеням, иначе — вернётся завтра. */
export async function completeReview(mistakesByLesson: Map<number, number>, database: AtlasDB = defaultDb, now = Date.now()) {
  await database.transaction('rw', [database.grammar, database.player, database.days], async () => {
    for (const [lessonId, mistakes] of mistakesByLesson) {
      const p = await database.grammar.get(lessonId)
      if (!p) continue
      const step = mistakes <= 1 ? Math.min(p.step + 1, GRAMMAR_INTERVAL_DAYS.length - 1) : Math.max(p.step - 1, 0)
      const days = mistakes <= 1 ? GRAMMAR_INTERVAL_DAYS[step] : 1
      await database.grammar.put({ ...p, step, dueAt: dueAfterDays(days, now), lastAt: now })
    }
    await addXp(database, XP_REVIEW_DONE)
    await updateDay(database, now, (d) => ({ grammarSessions: d.grammarSessions + 1 }))
  })
}

export { DAY }
