import { beforeEach, describe, expect, it } from 'vitest'
import { AtlasDB, ensureSeeded } from '../db'
import { addXp, levelForXp, levelProgress, xpForLevel } from './player'
import { grantIdiom, IDIOMS, maybeDropIdiom } from './idioms'
import { addCustomWords, CUSTOM_ISLAND, exportBackup, parseBackup, parseWordList, restoreBackup } from './backup'
import { buildPlacementQuestion, pickPlacementWords } from './placement'
import { getIslandStatuses, defeatBoss } from './boss'
import { fixTranslation, loadSession, markKnown, recordAnswer } from './training'
import { builtinDictionary } from '../data/dictionary'

let db: AtlasDB
const T0 = new Date(2026, 0, 10, 10).getTime()
beforeEach(async () => {
  db = new AtlasDB('s4-' + Math.random())
  await ensureSeeded(db)
})

describe('уровень игрока', () => {
  it('пороги: 2 → 100 XP, 3 → 300, 4 → 600', () => {
    expect([1, 2, 3, 4].map(xpForLevel)).toEqual([0, 100, 300, 600])
    expect([0, 99, 100, 299, 300, 600].map(levelForXp)).toEqual([1, 1, 2, 2, 3, 4])
    expect(levelProgress(150)).toMatchObject({ level: 2, current: 50, need: 200 })
  })
  it('опыт копится и повышает уровень', async () => {
    expect(await addXp(db, 90)).toEqual({ level: 1, leveledUp: false })
    expect(await addXp(db, 10)).toEqual({ level: 2, leveledUp: true })
    for (let i = 0; i < 20; i++) await recordAnswer(1, true, db, T0)
    expect(await db.player.get(1)).toMatchObject({ xp: 300, level: 3 })
  })
})

describe('редкие идиомы', () => {
  it('за победу над боссом — гарантированная идиома, без повторов', async () => {
    const got = new Set<number>()
    for (let i = 0; i < IDIOMS.length; i++) got.add((await grantIdiom(db))!.id)
    expect(got.size).toBe(IDIOMS.length)
    expect(await grantIdiom(db)).toBeNull()
  })
  it('на тренировке выпадают редко', async () => {
    expect(await maybeDropIdiom(db, () => 0.5)).toBeNull()
    expect(await maybeDropIdiom(db, () => 0.01)).not.toBeNull()
  })
})

describe('свои слова', () => {
  it('разбирает строки с разными разделителями и JSON', () => {
    const t = parseWordList('sunrise ; рассвет ; We woke up before sunrise.\nbrave\tсмелый\t\tadj\nhill - холм\n# комментарий\nпросто строка')
    expect(t.words.map((w) => w.en)).toEqual(['sunrise', 'brave', 'hill'])
    expect(t.words[1].partOfSpeech).toBe('adj')
    expect(t.errors).toHaveLength(1)
    const j = parseWordList('[{"en":"owl","ru":"сова","pos":"noun"},{"en":"x"}]')
    expect(j.words).toEqual([{ en: 'owl', ru: 'сова', example: '', partOfSpeech: 'noun' }])
    expect(j.errors).toHaveLength(1)
  })
  it('добавляются на остров «Мои слова», без повторов, и учатся раньше словаря', async () => {
    const { words } = parseWordList('sunrise ; рассвет\napple ; яблоко\nbrave ; смелый')
    expect(await addCustomWords(words, db)).toEqual({ added: 2, skipped: 1 })
    const s = await loadSession(db, T0)
    expect(s.slice(0, 2).map((i) => i.word.en)).toEqual(['sunrise', 'brave'])
    expect(s.every((i) => i.isNew)).toBe(true)
    // на карте и в боссах остров «Мои слова» не участвует
    expect((await getIslandStatuses(db)).map((x) => x.islandId)).not.toContain(CUSTOM_ISLAND.id)
  })
})

describe('экспорт и восстановление прогресса', () => {
  it('копия переносит прогресс, опыт, острова, свои слова, правки и идиомы', async () => {
    await recordAnswer(1, true, db, T0)
    await recordAnswer(2, false, db, T0)
    await markKnown(3, db, T0)
    await defeatBoss(1, db)
    await addCustomWords(parseWordList('sunrise ; рассвет').words, db)
    await fixTranslation(8, 'яблочко', db)
    await grantIdiom(db)
    const text = JSON.stringify(await exportBackup(db))

    // «новый телефон»
    const fresh = new AtlasDB('s4-fresh-' + Math.random())
    await ensureSeeded(fresh)
    await restoreBackup(parseBackup(text), fresh)

    expect(await fresh.progress.count()).toBe(3)
    expect(await fresh.progress.get(2)).toMatchObject({ wrong: 1 })
    expect((await fresh.player.get(1))!.xp).toBe((await db.player.get(1))!.xp)
    expect((await fresh.islands.get(2))!.unlocked).toBe(true)
    expect((await fresh.islands.get(1))!.bossDefeated).toBe(true)
    expect((await fresh.words.filter((w) => !!w.custom).toArray()).map((w) => w.en)).toEqual(['sunrise'])
    expect((await fresh.words.get(8))!.ru).toBe('яблочко')
    expect(await fresh.found.count()).toBe(1)
  })
  it('восстановление заменяет текущий прогресс', async () => {
    const empty = JSON.stringify(await exportBackup(db))
    await recordAnswer(1, true, db, T0)
    await restoreBackup(parseBackup(empty), db)
    expect(await db.progress.count()).toBe(0)
  })
  it('чужой или битый файл отклоняется понятной ошибкой', () => {
    expect(() => parseBackup('не json')).toThrow('не похож на JSON')
    expect(() => parseBackup('{"app":"other"}')).toThrow('Это не резервная копия')
    expect(() => parseBackup('{"app":"atlas-words","version":1,"player":{"xp":1},"progress":[{"wordId":"x"}]}')).toThrow('повреждена')
  })
})

describe('стартовый тест', () => {
  it('берёт 20 ещё не встреченных слов от частых к редким', async () => {
    await recordAnswer(1, true, db, T0)
    const w = await pickPlacementWords(db)
    expect(w).toHaveLength(20)
    expect(w[0].rank).toBe(2)
  })
  it('4 разных варианта, один верный', () => {
    const words = builtinDictionary.words
    for (const word of words.slice(0, 50)) {
      const q = buildPlacementQuestion(word, words)
      expect(q.options).toHaveLength(4)
      expect(new Set(q.options).size).toBe(4)
      expect(q.options[q.correctIndex]).toBe(word.ru)
    }
  })
  it('угаданное слово получает проверку через 60 дней и не тратит лимит новых', async () => {
    await markKnown(1, db, T0)
    expect(await db.progress.get(1)).toMatchObject({ step: 7, known: true })
    expect((await loadSession(db, T0)).filter((i) => i.isNew)).toHaveLength(5)
  })
})
