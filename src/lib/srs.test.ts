import { describe, expect, it } from 'vitest'
import {
  applyAnswer, checkTyped, dayStart, DAY, HOUR, levelForStep, markKnownProgress, MINUTE,
  modeForStep, newProgress, nextDueAfterCorrect,
} from './srs'

// Местное время: 10 января 2026, 15:00
const T = new Date(2026, 0, 10, 15, 0).getTime()
const at = (d: number, h: number, m = 0) => new Date(2026, 0, d, h, m).getTime()

describe('ступени после верного ответа', () => {
  const cases: [number, number, number][] = [
    // ступень, новая ступень, когда показать
    [0, 1, T + 10 * MINUTE],
    [1, 2, T + 1 * HOUR],
    [2, 3, T + 4 * HOUR],
    [3, 4, at(11, 4)], // на следующий день, с 4 утра
    [4, 5, at(13, 4)], // через 3 дня
    [5, 6, at(17, 4)], // через 7 дней
    [6, 7, at(31, 4)], // через 21 день
    [7, 7, new Date(2026, 2, 11, 4).getTime()], // выучено: через 60 дней, ступень не растёт
  ]
  it.each(cases)('ступень %i → %i', (step, next, due) => {
    const p = applyAnswer({ ...newProgress(1, T), step }, true, T)
    expect(p.step).toBe(next)
    expect(p.dueAt).toBe(due)
    expect(p.correct).toBe(1)
  })
})

describe('ошибка', () => {
  it('опускает на одну ступень и возвращает через 10 минут', () => {
    const p = applyAnswer({ ...newProgress(1, T), step: 5 }, false, T)
    expect(p).toMatchObject({ step: 4, dueAt: T + 10 * MINUTE, wrong: 1 })
  })
  it('не опускает ниже 0', () => {
    const p = applyAnswer(newProgress(1, T), false, T)
    expect(p.step).toBe(0)
  })
})

describe('учебный день', () => {
  it('начинается в 4 утра', () => {
    expect(dayStart(at(10, 15))).toBe(at(10, 4))
    expect(dayStart(at(11, 2))).toBe(at(10, 4)) // 2 ночи — ещё вчерашний день
    expect(dayStart(at(11, 4))).toBe(at(11, 4))
  })
  it('«на следующий день» после занятия в 00:30 — это утро того же числа', () => {
    expect(nextDueAfterCorrect(3, at(11, 0, 30))).toBe(at(11, 4))
  })
})

describe('режим и уровень', () => {
  it('с 4-й ступени слово печатают', () => {
    expect([0, 1, 2, 3].map(modeForStep)).toEqual(['swipe', 'swipe', 'swipe', 'swipe'])
    expect([4, 5, 6, 7].map(modeForStep)).toEqual(['type', 'type', 'type', 'type'])
  })
  it('яйцо, птенец, боец, легенда', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(levelForStep)).toEqual([
      'egg', 'egg', 'chick', 'chick', 'fighter', 'fighter', 'legend', 'legend',
    ])
  })
})

describe('«Уже знаю»', () => {
  it('ступень 7, проверка через 60 дней', () => {
    const p = markKnownProgress(1, T)
    expect(p.step).toBe(7)
    expect(p.known).toBe(true)
    expect(Math.round((p.dueAt - dayStart(T)) / DAY)).toBe(60)
  })
})

describe('проверка ввода', () => {
  it('регистр и пробелы не важны', () => expect(checkTyped('  Apple ', 'apple')).toBe('exact'))
  it('одна опечатка в длинном слове — почти верно', () => expect(checkTyped('aple', 'apple')).toBe('typo'))
  it('в коротком слове опечатка — ошибка', () => expect(checkTyped('ca', 'car')).toBe('wrong'))
  it('две ошибки — неверно', () => expect(checkTyped('appel', 'apple')).toBe('wrong'))
  it('пустой ввод — неверно', () => expect(checkTyped('', 'apple')).toBe('wrong'))
})
