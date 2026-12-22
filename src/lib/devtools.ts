import { db as defaultDb, type AtlasDB } from '../db'
import { HOUR } from './srs'

/**
 * Только для проверки: все слова первого открытого острова с живым боссом получают ступень 2
 * и немного случайных ошибок, чтобы босс выбрал «трудные» слова.
 */
export async function prepareIslandForBoss(database: AtlasDB = defaultDb, now = Date.now()) {
  const island = (await database.islands.orderBy('order').toArray()).find((i) => i.unlocked && !i.bossDefeated)
  if (!island) return null
  const words = await database.words.where('islandId').equals(island.id).toArray()
  await database.transaction('rw', database.progress, async () => {
    for (const w of words) {
      const p = await database.progress.get(w.id)
      if (p && p.step >= 2) continue
      await database.progress.put({
        wordId: w.id,
        step: 2,
        dueAt: now + 4 * HOUR,
        correct: (p?.correct ?? 0) + 2,
        wrong: p?.wrong ?? (w.rank * 7) % 4,
        firstSeenAt: p?.firstSeenAt ?? now - 24 * HOUR,
      })
    }
  })
  return island.name
}
