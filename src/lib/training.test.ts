import { beforeEach, describe, expect, it } from 'vitest'
import { AtlasDB, ensureSeeded } from '../db'
import { getOverview, loadSession, markKnown, recordAnswer, XP_PER_CORRECT } from './training'
import { DAY, HOUR, MINUTE } from './srs'

let db: AtlasDB
const T0 = new Date(2026, 0, 10, 10, 0).getTime() // 10 января, 10:00

beforeEach(async () => {
  db = new AtlasDB('test-' + Math.random())
  await ensureSeeded(db)
})

describe('база', () => {
  it('словарь загружается один раз, прогресс не теряется при повторном запуске', async () => {
    await recordAnswer(1, true, db, T0)
    await ensureSeeded(db)
    expect(await db.words.count()).toBe(200)
    expect((await db.progress.get(1))?.correct).toBe(1)
  })
  it('данные переживают «перезагрузку» (новое подключение к той же базе)', async () => {
    await recordAnswer(5, false, db, T0)
    const name = db.name
    db.close()
    const reopened = new AtlasDB(name)
    expect((await reopened.progress.get(5))?.wrong).toBe(1)
  })
})

describe('очередь', () => {
  it('в первый день — 5 новых слов первого острова, от частых к редким', async () => {
    const s = await loadSession(db, T0)
    expect(s.map((i) => i.word.rank)).toEqual([1, 2, 3, 4, 5])
    expect(s.every((i) => i.isNew && i.mode === 'swipe' && i.word.islandId === 1)).toBe(true)
  })
  it('лимит новых слов меняется в настройках', async () => {
    await db.player.update(1, { newPerDay: 8 })
    expect(await loadSession(db, T0)).toHaveLength(8)
  })
  it('после 5 новых слов в тот же день новых больше нет, на следующий день — снова 5', async () => {
    for (const i of await loadSession(db, T0)) await recordAnswer(i.word.id, true, db, T0)
    // через 10 минут эти 5 слов ждут повторения, а новых нет
    const later = await loadSession(db, T0 + 10 * MINUTE)
    expect(later.map((i) => i.isNew)).toEqual([false, false, false, false, false])
    // в 23:00 ещё тот же день
    expect((await getOverview(db, new Date(2026, 0, 10, 23).getTime())).newLeftToday).toBe(0)
    // на следующее утро — новые слова 6..10
    const next = (await loadSession(db, T0 + DAY)).filter((i) => i.isNew)
    expect(next.map((i) => i.word.rank)).toEqual([6, 7, 8, 9, 10])
  })
  it('слово не показывается раньше срока', async () => {
    await recordAnswer(1, true, db, T0)
    const ids = (t: number) => loadSession(db, t).then((s) => s.filter((i) => !i.isNew).map((i) => i.word.id))
    expect(await ids(T0 + 9 * MINUTE)).toEqual([])
    expect(await ids(T0 + 10 * MINUTE)).toEqual([1])
  })
  it('«Уже знаю» не тратит дневной лимит и уводит слово на 60 дней', async () => {
    await markKnown(1, db, T0)
    const s = await loadSession(db, T0)
    expect(s.map((i) => i.word.rank)).toEqual([2, 3, 4, 5, 6])
    expect((await loadSession(db, T0 + 59 * DAY)).some((i) => i.word.id === 1)).toBe(false)
    expect((await loadSession(db, T0 + 61 * DAY)).some((i) => i.word.id === 1)).toBe(true)
  })
})

describe('путь слова от яйца до легенды (с подменой времени)', () => {
  it('без ошибок слово проходит все ступени и переходит на ввод с 4-й', async () => {
    let now = T0
    const modes: string[] = []
    for (let expected = 0; expected < 7; expected++) {
      const item = (await loadSession(db, now)).find((i) => i.word.id === 1)!
      expect(item.step).toBe(expected)
      modes.push(item.mode)
      const p = await recordAnswer(1, true, db, now)
      now = p.dueAt
    }
    expect((await db.progress.get(1))?.step).toBe(7)
    expect(modes).toEqual(['swipe', 'swipe', 'swipe', 'swipe', 'type', 'type', 'type'])
  })
  it('ошибка на ступени 4 возвращает на свайп через 10 минут', async () => {
    await db.progress.put({ wordId: 1, step: 4, dueAt: T0, correct: 4, wrong: 0, firstSeenAt: T0 - 5 * DAY })
    await recordAnswer(1, false, db, T0)
    const item = (await loadSession(db, T0 + 10 * MINUTE)).find((i) => i.word.id === 1)!
    expect(item).toMatchObject({ step: 3, mode: 'swipe' })
  })
  it('повторения идут раньше новых, самые давние — первыми', async () => {
    await recordAnswer(3, true, db, T0) // до T0+10м
    await recordAnswer(2, true, db, T0 - 5 * MINUTE) // до T0+5м
    const s = await loadSession(db, T0 + HOUR)
    expect(s.slice(0, 2).map((i) => i.word.id)).toEqual([2, 3])
    expect(s.slice(2).every((i) => i.isNew)).toBe(true)
  })
})

describe('очки', () => {
  it('верный ответ даёт очки, ошибка — нет', async () => {
    await recordAnswer(1, true, db, T0)
    await recordAnswer(2, false, db, T0)
    expect((await db.player.get(1))?.xp).toBe(XP_PER_CORRECT)
    expect(await db.progress.get(2)).toMatchObject({ correct: 0, wrong: 1 })
  })
})
