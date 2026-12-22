import { beforeEach, describe, expect, it } from 'vitest'
import { AtlasDB, ensureSeeded } from '../db'
import { formsOf, usesWord } from './wordforms'
import { LESSONS, checkExercise, completeLesson, completeReview, dueLessons, lessonStates, starsFor, tilesFor, buildReview } from './grammar'
import { analyze, buildTask, saveEntry, knownWords, MIN_WORDS } from './journal'
import { claimChest, getDaily } from './quests'
import { recordAnswer } from './training'
import { DAY, HOUR } from './srs'

let db: AtlasDB
let n = 0
beforeEach(async () => {
  db = new AtlasDB(`stage5-${n++}`)
  await ensureSeeded(db)
})

// 10 января 2026, 12:00 по местному времени
const NOON = new Date(2026, 0, 10, 12).getTime()

describe('формы слов', () => {
  it('засчитывает правильные и неправильные формы', () => {
    expect(usesWord('She cooks dinner', 'cook')).toBe(true)
    expect(usesWord('I was cooking', 'cook')).toBe(true)
    expect(usesWord('We went home', 'go')).toBe(true)
    expect(usesWord('He goes home', 'go')).toBe(true)
    expect(usesWord('The bus stopped', 'stop')).toBe(true)
    expect(usesWord('I am sitting', 'sit')).toBe(true)
    expect(usesWord('Two cities', 'city')).toBe(true)
    expect(usesWord('She studied', 'study')).toBe(true)
    expect(usesWord('I was driving', 'drive')).toBe(true)
    expect(usesWord('Many people', 'person')).toBe(true)
  })
  it('не путает разные слова', () => {
    expect(usesWord('I like my cooker', 'cook')).toBe(true) // cooker допустимо, это форма -er
    expect(usesWord('Golden sunset', 'go')).toBe(false)
    expect(usesWord('The cat sat', 'eat')).toBe(false)
    expect(formsOf('stop').has('stopped')).toBe(true)
  })
})

describe('грамматика', () => {
  it('в каждом уроке есть теория и упражнения с ответами', () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(10)
    for (const l of LESSONS) {
      expect(l.theory.length).toBeGreaterThan(0)
      expect(l.exercises.length).toBeGreaterThanOrEqual(8)
      for (const e of l.exercises) {
        expect(e.answers.length).toBeGreaterThan(0)
        if (e.type === 'choice') expect(e.options).toContain(e.answers[0])
        if (e.type === 'choice' || e.type === 'type') expect(e.q).toContain('___')
        if (e.type === 'order') expect(checkExercise(e, e.tiles!.join(' '))).toBe(true)
      }
    }
  })
  it('проверка ответа прощает регистр, точку и апостроф', () => {
    const ex = LESSONS[3].exercises.find((e) => e.type === 'type' && e.answers.includes("don't"))!
    expect(checkExercise(ex, 'Don’t')).toBe(true)
    expect(checkExercise(ex, 'do not')).toBe(true)
    expect(checkExercise(ex, 'doesn’t')).toBe(false)
  })
  it('плитки: первое слово с маленькой буквы, I остаётся', () => {
    expect(tilesFor('The fridge is empty.')).toEqual(['the', 'fridge', 'is', 'empty'])
    expect(tilesFor('I am drinking tea.')).toEqual(['I', 'am', 'drinking', 'tea'])
  })
  it('звёзды за ошибки', () => {
    expect(starsFor(0)).toBe(3)
    expect(starsFor(2)).toBe(2)
    expect(starsFor(5)).toBe(1)
  })
  it('урок открывает следующий и возвращается на повторение на следующий день', async () => {
    let states = lessonStates(await db.grammar.toArray(), NOON)
    expect(states.get(1)).toBe('open')
    expect(states.get(2)).toBe('locked')
    const r = await completeLesson(1, 0, db, NOON)
    expect(r.stars).toBe(3)
    states = lessonStates(await db.grammar.toArray(), NOON)
    expect(states.get(1)).toBe('done')
    expect(states.get(2)).toBe('open')
    expect(await dueLessons(db, NOON + 12 * HOUR)).toEqual([]) // в 00:00 ещё рано
    expect(await dueLessons(db, NOON + DAY)).toEqual([1])
    expect((await db.player.get(1))!.xp).toBe(30)
  })
  it('разминка двигает правило по ступеням, ошибки возвращают его завтра', async () => {
    await completeLesson(1, 0, db, NOON)
    await completeLesson(2, 0, db, NOON)
    const t = NOON + DAY
    const review = buildReview(await dueLessons(db, t))
    expect(review.length).toBe(6)
    await completeReview(new Map([[1, 0], [2, 3]]), db, t)
    const g1 = (await db.grammar.get(1))!
    const g2 = (await db.grammar.get(2))!
    expect(g1.step).toBe(1)
    expect(g1.dueAt - t).toBeGreaterThan(2 * DAY) // через 3 дня
    expect(g2.step).toBe(0)
    expect(g2.dueAt - t).toBeLessThan(DAY)
  })
})

describe('дневник', () => {
  async function learn(ids: number[], now = NOON) {
    for (const id of ids) await recordAnswer(id, true, db, now)
  }

  it('задание собирается из встреченных слов и не меняется в течение дня', async () => {
    await learn([1, 2, 3, 4, 5])
    const a = await buildTask(db, NOON)
    const b = await buildTask(db, NOON + HOUR)
    expect(a.words).toHaveLength(3)
    expect(a.words.map((w) => w.id)).toEqual(b.words.map((w) => w.id))
    expect(a.words.every((w) => [1, 2, 3, 4, 5].includes(w.id))).toBe(true)
  })

  it('засчитывает слова, бонус за все слова и правило, сохраняет и освежает слова', async () => {
    await learn([1, 2, 3, 4])
    const task = await buildTask(db, NOON)
    task.lessonId = 3
    const [a, b, c] = task.words
    const text = `Every day my friend ${a.en}s. I like ${b.en} and ${c.en}. She works a lot in the city.`
    const known = await knownWords(db)
    const res = analyze(text, task, known)
    expect(res.used.length).toBe(3)
    expect(res.enough).toBe(text.split(' ').length >= MIN_WORDS)
    expect(res.grammarUsed).toBe(true)
    expect(res.xp).toBeGreaterThanOrEqual(3 * 20 + 15 + 15)

    // через 10 минут слова «созрели»: запись засчитывает их как верный ответ
    const later = NOON + HOUR
    const before = (await db.progress.get(a.id))!
    const saved = await saveEntry(text, task, res, db, later)
    const after = (await db.progress.get(a.id))!
    expect(after.written).toBe(1)
    expect(after.step).toBe(before.step + 1)
    expect(saved.refreshed).toContain(a.id)
    expect(await db.journal.count()).toBe(1)
  })

  it('короткий текст не даёт опыта', async () => {
    await learn([1, 2, 3])
    const task = await buildTask(db, NOON)
    const res = analyze(task.words.map((w) => w.en).join(' '), task, [])
    expect(res.enough).toBe(false)
    expect(res.xp).toBe(0)
  })
})

describe('задания дня', () => {
  it('три задания открывают сундук один раз', async () => {
    for (let i = 1; i <= 5; i++) await recordAnswer(i, true, db, NOON)
    let state = await getDaily(db, NOON)
    expect(state.quests.find((q) => q.id === 'cards')!.done).toBe(true) // новых на сегодня было 5 — их хватает
    expect(state.allDone).toBe(false)
    expect(await claimChest(db, NOON)).toBeNull()

    await completeLesson(1, 0, db, NOON)
    const task = await buildTask(db, NOON)
    const text = `I ${task.words.map((w) => w.en).join(' and ')} every day at home with my good friends.`
    await saveEntry(text, task, analyze(text, task, []), db, NOON)

    state = await getDaily(db, NOON)
    expect(state.allDone).toBe(true)
    expect(state.week[6]).toMatchObject({ today: true, active: true })
    expect(state.activeDays).toBe(1)
    const xp = (await db.player.get(1))!.xp
    const chest = await claimChest(db, NOON)
    expect(chest?.xp).toBe(50)
    expect(chest?.idiom).not.toBeNull()
    expect((await db.player.get(1))!.xp).toBe(xp + 50)
    expect(await claimChest(db, NOON)).toBeNull()
    // новый день — новые задания
    expect((await getDaily(db, NOON + DAY)).chestClaimed).toBe(false)
  })
})
