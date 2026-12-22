import type { AtlasDB } from '../db'
import type { DayLog } from '../types'
import { dayStart } from './srs'

/** Ключ учебного дня (день начинается в 4 утра): 2026-01-10 */
export function dayKey(now = Date.now()): string {
  const d = new Date(dayStart(now))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export async function getDay(database: AtlasDB, now = Date.now()): Promise<DayLog> {
  const day = dayKey(now)
  const saved = await database.days.get(day)
  if (saved) return saved
  return { day, answers: 0, grammarSessions: 0, chestClaimed: false }
}

export async function updateDay(database: AtlasDB, now: number, patch: (d: DayLog) => Partial<DayLog>) {
  const d = await getDay(database, now)
  await database.days.put({ ...d, ...patch(d) })
}
