import type { AtlasDB } from '../db'

/** Сколько всего опыта нужно для уровня L: 2 → 100, 3 → 300, 4 → 600, 5 → 1000 … */
export function xpForLevel(level: number): number {
  return (50 * level * (level - 1))
}

export function levelForXp(xp: number): number {
  let level = 1
  while (xp >= xpForLevel(level + 1)) level++
  return level
}

/** Доля пути до следующего уровня, 0..1 */
export function levelProgress(xp: number) {
  const level = levelForXp(xp)
  const from = xpForLevel(level)
  const to = xpForLevel(level + 1)
  return { level, current: xp - from, need: to - from, ratio: (xp - from) / (to - from) }
}

/** Начисляет опыт и пересчитывает уровень. Вызывать внутри транзакции с таблицей player или без неё. */
export async function addXp(database: AtlasDB, amount: number) {
  const player = await database.player.get(1)
  if (!player) return { level: 1, leveledUp: false }
  const xp = player.xp + amount
  const level = levelForXp(xp)
  await database.player.update(1, { xp, level })
  return { level, leveledUp: level > player.level }
}
