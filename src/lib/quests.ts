import { db as defaultDb, type AtlasDB } from '../db'
import { getDay, updateDay, dayKey } from './day'
import { entriesToday } from './journal'
import { getOverview } from './training'
import { addXp } from './player'
import { grantIdiom, type Idiom } from './idioms'
import { DAY, dayStart } from './srs'

export const ANSWERS_GOAL = 10
export const CHEST_XP = 50

export interface Quest {
  id: 'cards' | 'grammar' | 'journal'
  title: string
  hint: string
  progress: number
  goal: number
  done: boolean
}

export interface DailyState {
  quests: Quest[]
  allDone: boolean
  chestClaimed: boolean
  /** Последние 7 дней: был ли день с хоть одним заданием */
  week: { day: string; label: string; active: boolean; today: boolean }[]
  /** Всего дней, когда занимался */
  activeDays: number
}

const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']

export async function getDaily(database: AtlasDB = defaultDb, now = Date.now()): Promise<DailyState> {
  const [day, journalCount, overview, allDays, entries] = await Promise.all([
    getDay(database, now),
    entriesToday(database, now),
    getOverview(database, now),
    database.days.toArray(),
    database.journal.toArray(),
  ])
  // Если карточек на сегодня меньше цели — хватит пройти все, что есть
  const available = overview.dueNow + overview.newLeftToday
  const cardsGoal = Math.max(1, Math.min(ANSWERS_GOAL, day.answers + available))
  const quests: Quest[] = [
    { id: 'cards', title: 'Карточки', hint: `Ответь на ${cardsGoal} карточек`, progress: Math.min(day.answers, cardsGoal), goal: cardsGoal, done: day.answers >= cardsGoal },
    { id: 'grammar', title: 'Правило', hint: 'Пройди урок или разминку грамматики', progress: Math.min(day.grammarSessions, 1), goal: 1, done: day.grammarSessions >= 1 },
    { id: 'journal', title: 'Дневник', hint: 'Напиши запись с выученными словами', progress: Math.min(journalCount, 1), goal: 1, done: journalCount >= 1 },
  ]

  const activeSet = new Set(allDays.filter((d) => (d.answers ?? 0) > 0 || d.grammarSessions > 0).map((d) => d.day))
  for (const e of entries) activeSet.add(dayKey(e.createdAt))
  const today = dayStart(now)
  const week = Array.from({ length: 7 }, (_, i) => {
    const t = today - (6 - i) * DAY + 12 * 60 * 60_000 // полдень — чтобы не споткнуться о переход на летнее время
    const key = dayKey(t)
    return { day: key, label: WEEKDAYS[new Date(t).getDay()], active: activeSet.has(key), today: i === 6 }
  })
  return { quests, allDone: quests.every((q) => q.done), chestClaimed: day.chestClaimed, week, activeDays: activeSet.size }
}

/** Открыть сундук дня: опыт и идиома (если ещё не все найдены). */
export async function claimChest(database: AtlasDB = defaultDb, now = Date.now()): Promise<{ xp: number; idiom: Idiom | null } | null> {
  const state = await getDaily(database, now)
  if (!state.allDone || state.chestClaimed) return null
  await updateDay(database, now, () => ({ chestClaimed: true }))
  await addXp(database, CHEST_XP)
  const idiom = await grantIdiom(database)
  return { xp: CHEST_XP, idiom }
}
