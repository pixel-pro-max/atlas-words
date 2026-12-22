import { db as defaultDb, type AtlasDB } from '../db'
import type { Progress, Word } from '../types'
import { shuffle, type Rng } from './random'
import { applyAnswer, newProgress, type CardMode } from './srs'
import { XP_PER_CORRECT } from './training'
import { addXp } from './player'

export const BOSS_HP = 10
export const PLAYER_LIVES = 3
export const BOSS_WORDS = 10
export const ANSWER_TIME_MS = 10_000
export const CRIT_STREAK = 3
export const CRIT_DAMAGE = 2
export const BOSS_READY_STEP = 2
export const XP_BOSS_WIN = 100

export const BOSS_NAMES: Record<number, string> = {
  1: 'Жадная Клякса',
  2: 'Пыльный Пятноглаз',
  3: 'Клякса-Бродяга',
  4: 'Дедлайнище',
  5: 'Баг-Клякса',
}
export const bossName = (islandId: number) => BOSS_NAMES[islandId] ?? `Клякса №${islandId}`

export interface IslandStatus {
  islandId: number
  total: number
  /** Слов на ступени 2 и выше */
  ready: number
  /** Слов, которые уже встречались */
  seen: number
  unlocked: boolean
  bossDefeated: boolean
  bossAvailable: boolean
}

export function computeIslandStatus(
  island: { id: number; unlocked: boolean; bossDefeated: boolean },
  words: Word[],
  progress: Map<number, Progress>,
): IslandStatus {
  const own = words.filter((w) => w.islandId === island.id)
  const ready = own.filter((w) => (progress.get(w.id)?.step ?? -1) >= BOSS_READY_STEP).length
  const seen = own.filter((w) => progress.has(w.id)).length
  return {
    islandId: island.id,
    total: own.length,
    ready,
    seen,
    unlocked: island.unlocked,
    bossDefeated: island.bossDefeated,
    bossAvailable: island.unlocked && own.length > 0 && ready === own.length,
  }
}

export async function getIslandStatuses(database: AtlasDB = defaultDb): Promise<IslandStatus[]> {
  const [islands, words, progress] = await Promise.all([
    database.islands.orderBy('order').toArray(),
    database.words.toArray(),
    database.progress.toArray(),
  ])
  const map = new Map(progress.map((p) => [p.wordId, p]))
  return islands.filter((i) => i.archipelago > 0).map((i) => computeIslandStatus(i, words, map))
}

/** 10 слов острова с наибольшим числом ошибок (при равенстве — более слабые и более частые). */
export function pickBossWords(words: Word[], progress: Map<number, Progress>, count = BOSS_WORDS): Word[] {
  return [...words]
    .sort((a, b) => {
      const pa = progress.get(a.id)
      const pb = progress.get(b.id)
      return (pb?.wrong ?? 0) - (pa?.wrong ?? 0) || (pa?.step ?? 0) - (pb?.step ?? 0) || a.rank - b.rank
    })
    .slice(0, count)
}

export async function loadBossWords(islandId: number, database: AtlasDB = defaultDb) {
  const words = await database.words.where('islandId').equals(islandId).toArray()
  const progress = await database.progress.bulkGet(words.map((w) => w.id))
  const map = new Map(progress.filter((p): p is Progress => !!p).map((p) => [p.wordId, p]))
  return pickBossWords(words, map)
}

// ---------- Ход боя (чистые функции) ----------

export type Outcome = 'fight' | 'win' | 'lose'

export interface BattleState {
  wordIds: number[]
  erased: number[]
  current: number
  hp: number
  lives: number
  streak: number
  turn: number
  wrongIds: number[]
  lastHit: { damage: number; crit: boolean } | null
  outcome: Outcome
}

export function startBattle(wordIds: number[], rng: Rng = Math.random): BattleState {
  return {
    wordIds: shuffle(wordIds, rng),
    erased: [],
    current: 0,
    hp: BOSS_HP,
    lives: PLAYER_LIVES,
    streak: 0,
    turn: 0,
    wrongIds: [],
    lastHit: null,
    outcome: 'fight',
  }
}

/** Чередование: чётный ход — свайп, нечётный — ввод слова. */
export const modeForTurn = (turn: number): CardMode => (turn % 2 === 0 ? 'swipe' : 'type')

export const currentWordId = (s: BattleState) => s.wordIds[s.current]

export function answerBattle(s: BattleState, correct: boolean): BattleState {
  if (s.outcome !== 'fight') return s
  const id = currentWordId(s)
  if (correct) {
    const streak = s.streak + 1
    const crit = streak >= CRIT_STREAK
    const damage = crit ? CRIT_DAMAGE : 1
    const hp = Math.max(0, s.hp - damage)
    return {
      ...s,
      hp,
      streak: crit ? 0 : streak,
      erased: s.erased.includes(id) ? s.erased : [...s.erased, id],
      lastHit: { damage, crit },
      outcome: hp === 0 ? 'win' : 'fight',
    }
  }
  const lives = s.lives - 1
  return {
    ...s,
    lives,
    streak: 0,
    wrongIds: s.wrongIds.includes(id) ? s.wrongIds : [...s.wrongIds, id],
    lastHit: null,
    outcome: lives <= 0 ? 'lose' : 'fight',
  }
}

/** Следующий ход: следующее ещё не стёртое слово по кругу. */
export function nextTurn(s: BattleState): BattleState {
  if (s.outcome !== 'fight') return s
  const n = s.wordIds.length
  for (let k = 1; k <= n; k++) {
    const i = (s.current + k) % n
    if (!s.erased.includes(s.wordIds[i])) return { ...s, current: i, turn: s.turn + 1, lastHit: null }
  }
  return { ...s, turn: s.turn + 1, lastHit: null }
}

// ---------- Запись результатов ----------

/**
 * Верный ответ в бою даёт опыт, расписание не меняет.
 * Ошибка отправляет слово в повторение: ступень вниз, вернётся через 10 минут.
 */
export async function recordBattleAnswer(wordId: number, correct: boolean, database: AtlasDB = defaultDb, now = Date.now()) {
  await database.transaction('rw', database.progress, database.player, async () => {
    if (correct) {
      await addXp(database, XP_PER_CORRECT)
      return
    }
    const before = (await database.progress.get(wordId)) ?? newProgress(wordId, now)
    await database.progress.put(applyAnswer(before, false, now))
  })
}

/** Победа: босс повержен, следующий остров открыт. Возвращает id открытого острова. */
export async function defeatBoss(islandId: number, database: AtlasDB = defaultDb): Promise<number | null> {
  return database.transaction('rw', database.islands, database.player, async () => {
    const island = await database.islands.get(islandId)
    if (!island) return null
    await database.islands.update(islandId, { bossDefeated: true })
    const next = (await database.islands.orderBy('order').toArray()).find((i) => i.archipelago > 0 && i.order > island.order)
    await addXp(database, XP_BOSS_WIN)
    if (!next) return null
    await database.islands.update(next.id, { unlocked: true })
    return next.id
  })
}
