import { beforeEach, describe, expect, it } from 'vitest'
import { AtlasDB, ensureSeeded } from '../db'
import {
  answerBattle, BOSS_HP, defeatBoss, getIslandStatuses, loadBossWords, modeForTurn, nextTurn,
  PLAYER_LIVES, recordBattleAnswer, startBattle, currentWordId, type BattleState,
} from './boss'
import { prepareIslandForBoss } from './devtools'
import { loadSession } from './training'
import { MINUTE } from './srs'

const ids = Array.from({ length: 10 }, (_, i) => i + 1)
const noShuffle = () => 0.999 // shuffle оставляет порядок почти как есть — нам важна только детерминированность
const run = (s: BattleState, answers: boolean[]) =>
  answers.reduce((st, a) => nextTurn(answerBattle(st, a)), s)

describe('правила боя', () => {
  it('у босса 10 HP, у игрока 3 жизни', () => {
    const s = startBattle(ids, noShuffle)
    expect(s.hp).toBe(BOSS_HP)
    expect(s.lives).toBe(PLAYER_LIVES)
    expect([...s.wordIds].sort((a, b) => a - b)).toEqual(ids)
  })
  it('верный ответ снимает 1 HP и стирает слово с тела босса', () => {
    const s0 = startBattle(ids, noShuffle)
    const s = answerBattle(s0, true)
    expect(s.hp).toBe(9)
    expect(s.erased).toEqual([currentWordId(s0)])
  })
  it('ошибка отнимает жизнь и сбрасывает серию', () => {
    let s = startBattle(ids, noShuffle)
    s = run(s, [true, true])
    s = answerBattle(s, false)
    expect(s.lives).toBe(2)
    expect(s.streak).toBe(0)
    expect(s.hp).toBe(8)
  })
  it('три верных подряд — критический удар −2 HP', () => {
    let s = startBattle(ids, noShuffle)
    s = run(s, [true, true])
    s = answerBattle(s, true)
    expect(s.lastHit).toEqual({ damage: 2, crit: true })
    expect(s.hp).toBe(10 - 1 - 1 - 2)
  })
  it('без ошибок босс падает за 8 ходов (2 крита)', () => {
    let s = startBattle(ids, noShuffle)
    let turns = 0
    while (s.outcome === 'fight') {
      s = answerBattle(s, true)
      turns++
      s = nextTurn(s)
    }
    expect(s.outcome).toBe('win')
    expect(turns).toBe(8)
  })
  it('три ошибки — поражение', () => {
    const s = run(startBattle(ids, noShuffle), [false, false, false])
    expect(s.outcome).toBe('lose')
    expect(s.wrongIds).toHaveLength(3)
  })
  it('после ошибки слово вернётся в бою, стёртые — нет', () => {
    let s = startBattle([1, 2, 3], noShuffle)
    const order = [...s.wordIds]
    const seen = [currentWordId(s)]
    s = nextTurn(answerBattle(s, true)) // первое стёрто
    seen.push(currentWordId(s))
    s = nextTurn(answerBattle(s, false)) // второе — ошибка
    seen.push(currentWordId(s))
    s = nextTurn(answerBattle(s, true)) // третье стёрто
    seen.push(currentWordId(s))
    expect(seen).toEqual([order[0], order[1], order[2], order[1]])
  })
  it('свайп и ввод чередуются', () => {
    expect([0, 1, 2, 3].map(modeForTurn)).toEqual(['swipe', 'type', 'swipe', 'type'])
  })
})

let db: AtlasDB
beforeEach(async () => {
  db = new AtlasDB('boss-' + Math.random())
  await ensureSeeded(db)
})

describe('доступ к боссу и награда', () => {
  it('босс недоступен, пока не все слова острова на ступени 2', async () => {
    let st = (await getIslandStatuses(db))[0]
    expect(st.bossAvailable).toBe(false)
    const words = await db.words.where('islandId').equals(1).toArray()
    for (const w of words.slice(0, 39)) {
      await db.progress.put({ wordId: w.id, step: 2, dueAt: 0, correct: 2, wrong: 0 })
    }
    st = (await getIslandStatuses(db))[0]
    expect(st).toMatchObject({ ready: 39, bossAvailable: false })
    await db.progress.put({ wordId: words[39].id, step: 2, dueAt: 0, correct: 2, wrong: 0 })
    expect((await getIslandStatuses(db))[0].bossAvailable).toBe(true)
  })
  it('закрытый остров не даёт босса, даже если слова готовы', async () => {
    const words = await db.words.where('islandId').equals(2).toArray()
    for (const w of words) await db.progress.put({ wordId: w.id, step: 3, dueAt: 0, correct: 3, wrong: 0 })
    expect((await getIslandStatuses(db))[1].bossAvailable).toBe(false)
  })
  it('в бой идут 10 слов с наибольшим числом ошибок', async () => {
    const words = await db.words.where('islandId').equals(1).toArray()
    for (const w of words) await db.progress.put({ wordId: w.id, step: 2, dueAt: 0, correct: 1, wrong: 0 })
    const hard = [5, 12, 17, 20, 23, 28, 31, 33, 36, 40]
    for (const [i, id] of hard.entries()) await db.progress.update(id, { wrong: i + 1 })
    const chosen = (await loadBossWords(1, db)).map((w) => w.id).sort((a, b) => a - b)
    expect(chosen).toEqual(hard)
  })
  it('ошибка в бою отправляет слово в повторение, верный ответ расписание не трогает', async () => {
    const T = 1_000_000
    await db.progress.put({ wordId: 1, step: 2, dueAt: T + 4 * 60 * MINUTE, correct: 2, wrong: 0 })
    await db.progress.put({ wordId: 2, step: 2, dueAt: T + 4 * 60 * MINUTE, correct: 2, wrong: 0 })
    await recordBattleAnswer(1, false, db, T)
    await recordBattleAnswer(2, true, db, T)
    expect(await db.progress.get(1)).toMatchObject({ step: 1, dueAt: T + 10 * MINUTE, wrong: 1 })
    expect(await db.progress.get(2)).toMatchObject({ step: 2, dueAt: T + 4 * 60 * MINUTE })
    // после ошибки босс снова недоступен, пока слово не вернётся на ступень 2
    expect((await getIslandStatuses(db))[0].bossAvailable).toBe(false)
    const session = await loadSession(db, T + 10 * MINUTE)
    expect(session.some((i) => i.word.id === 1)).toBe(true)
  })
  it('победа открывает следующий остров и даёт опыт; новые слова идут и из него', async () => {
    const opened = await defeatBoss(1, db)
    expect(opened).toBe(2)
    const islands = await db.islands.orderBy('order').toArray()
    expect(islands[0]).toMatchObject({ bossDefeated: true, unlocked: true })
    expect(islands[1].unlocked).toBe(true)
    expect(islands[2].unlocked).toBe(false)
    expect((await db.player.get(1))?.xp).toBe(100)
  })
  it('прогресс боя переживает перезагрузку', async () => {
    await defeatBoss(1, db)
    const name = db.name
    db.close()
    const again = new AtlasDB(name)
    expect((await again.islands.get(2))?.unlocked).toBe(true)
  })
  it('тестовая кнопка готовит первый остров к бою', async () => {
    expect(await prepareIslandForBoss(db)).toBe('Еда')
    expect((await getIslandStatuses(db))[0].bossAvailable).toBe(true)
  })
})
