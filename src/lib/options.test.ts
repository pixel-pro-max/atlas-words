import { describe, expect, it } from 'vitest'
import { builtinDictionary } from '../data/dictionary'
import { buildQuestion, isConfusable, pickDistractor } from './options'

const words = builtinDictionary.words
const byEn = (en: string) => words.find((w) => w.en === en)!

describe('словарь', () => {
  it('5 островов по 40 слов, ранги по порядку', () => {
    expect(builtinDictionary.islands).toHaveLength(5)
    for (const isl of builtinDictionary.islands) {
      expect(words.filter((w) => w.islandId === isl.id)).toHaveLength(40)
    }
    expect(words.map((w) => w.rank)).toEqual(words.map((_, i) => i + 1))
  })
  it('открыт только первый остров', () => {
    expect(builtinDictionary.islands.filter((i) => i.unlocked).map((i) => i.id)).toEqual([1])
  })
  it('у каждого слова есть перевод и пример', () => {
    for (const w of words) {
      expect(w.ru.length).toBeGreaterThan(0)
      expect(w.example.length).toBeGreaterThan(0)
    }
  })
})

describe('неверный вариант', () => {
  it('из той же темы и той же части речи', () => {
    for (const w of words) {
      for (let i = 0; i < 5; i++) {
        const d = pickDistractor(w, words)
        expect(d.islandId).toBe(w.islandId)
        expect(d.partOfSpeech).toBe(w.partOfSpeech)
        expect(d.id).not.toBe(w.id)
      }
    }
  })
  it('синонимы исключены', () => {
    const cook = byEn('cook')
    expect(isConfusable(cook, byEn('boil'))).toBe(true)
    for (let i = 0; i < 200; i++) expect(pickDistractor(cook, words).en).not.toBe('boil')
  })
  it('слово с тем же переводом исключено', () => {
    const a = { ...byEn('work'), id: 9001, en: 'job' }
    expect(isConfusable(byEn('work'), a)).toBe(true)
  })
  it('если в теме нет подходящих — берёт ту же часть речи из других тем', () => {
    const lonely = { ...byEn('far'), id: 9002, islandId: 99 }
    const d = pickDistractor(lonely, [...words, lonely])
    expect(d.partOfSpeech).toBe('adj')
  })
})

describe('карточка', () => {
  it('верный перевод встаёт слева и справа примерно поровну', () => {
    const w = byEn('apple')
    let left = 0
    for (let i = 0; i < 1000; i++) {
      const q = buildQuestion(w, words)
      expect([q.left, q.right]).toContain('яблоко')
      expect(q.left).not.toBe(q.right)
      expect(q.correctSide === 'left' ? q.left : q.right).toBe('яблоко')
      if (q.correctSide === 'left') left++
    }
    expect(left).toBeGreaterThan(400)
    expect(left).toBeLessThan(600)
  })
})
