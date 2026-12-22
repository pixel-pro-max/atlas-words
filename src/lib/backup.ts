import { db as defaultDb, DEFAULT_PLAYER, type AtlasDB } from '../db'
import { builtinDictionary } from '../data/dictionary'
import type { DayLog, FoundIdiom, GrammarProgress, Island, JournalEntry, PartOfSpeech, Player, Progress, Word } from '../types'

export const CUSTOM_ISLAND: Island = {
  id: 1000,
  name: 'Мои слова',
  order: 1000,
  archipelago: 0,
  unlocked: true,
  bossDefeated: false,
}
const CUSTOM_ID_START = 100_001

// ---------- Свои слова ----------

export interface ParsedWord {
  en: string
  ru: string
  example: string
  partOfSpeech: PartOfSpeech
}

const POS: Record<string, PartOfSpeech> = {
  noun: 'noun', n: 'noun', 'сущ': 'noun',
  verb: 'verb', v: 'verb', 'глаг': 'verb',
  adj: 'adj', 'прил': 'adj',
  adv: 'adv', 'нареч': 'adv',
}

/**
 * Разбирает список слов. Поддерживает JSON-массив [{en, ru, example}]
 * и текст по строке на слово: «en ; ru ; пример ; часть речи» (разделитель — таб, «;» или « - »).
 */
export function parseWordList(text: string): { words: ParsedWord[]; errors: string[] } {
  const words: ParsedWord[] = []
  const errors: string[] = []
  const trimmed = text.trim()
  if (!trimmed) return { words, errors }

  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed)
      if (!Array.isArray(arr)) throw new Error()
      arr.forEach((o, i) => {
        if (o && typeof o.en === 'string' && typeof o.ru === 'string' && o.en.trim() && o.ru.trim()) {
          words.push({
            en: o.en.trim(),
            ru: o.ru.trim(),
            example: typeof o.example === 'string' ? o.example.trim() : '',
            partOfSpeech: POS[String(o.pos ?? o.partOfSpeech ?? '').toLowerCase().replace('.', '')] ?? 'other',
          })
        } else errors.push(`Элемент ${i + 1}: нужны поля en и ru`)
      })
    } catch {
      errors.push('Не удалось прочитать JSON')
    }
    return { words, errors }
  }

  trimmed.split(/\r?\n/).forEach((line, i) => {
    const l = line.trim()
    if (!l || l.startsWith('#')) return
    const parts = (l.includes('\t') ? l.split('\t') : l.includes(';') ? l.split(';') : l.split(/\s+[-–—]\s+/)).map((s) => s.trim())
    const [en, ru, example = '', pos = ''] = parts
    if (!en || !ru) {
      errors.push(`Строка ${i + 1}: нужно «слово ; перевод»`)
      return
    }
    words.push({ en, ru, example, partOfSpeech: POS[pos.toLowerCase().replace('.', '')] ?? 'other' })
  })
  return { words, errors }
}

/** Добавляет свои слова на остров «Мои слова». Они идут в изучение раньше словаря. Повторы пропускаются. */
export async function addCustomWords(parsed: ParsedWord[], database: AtlasDB = defaultDb) {
  return database.transaction('rw', database.words, database.islands, async () => {
    if (!(await database.islands.get(CUSTOM_ISLAND.id))) await database.islands.put(CUSTOM_ISLAND)
    const existing = new Set((await database.words.toArray()).map((w) => w.en.toLowerCase()))
    const lastId = (await database.words.orderBy('id').last())?.id ?? 0
    let id = Math.max(CUSTOM_ID_START, lastId + 1)
    const added: Word[] = []
    let skipped = 0
    for (const p of parsed) {
      const key = p.en.toLowerCase()
      if (existing.has(key)) {
        skipped++
        continue
      }
      existing.add(key)
      added.push({
        id,
        en: p.en,
        ru: p.ru,
        example: p.example || `${p.en}.`,
        partOfSpeech: p.partOfSpeech,
        islandId: CUSTOM_ISLAND.id,
        // отрицательный ранг: свои слова учатся раньше словаря, в порядке добавления
        rank: -1_000_000 + id,
        custom: true,
      })
      id++
    }
    await database.words.bulkPut(added)
    return { added: added.length, skipped }
  })
}

// ---------- Резервная копия ----------

export interface Backup {
  app: 'atlas-words'
  version: 1
  exportedAt: string
  player: Player
  progress: Progress[]
  islands: Pick<Island, 'id' | 'unlocked' | 'bossDefeated'>[]
  customWords: Word[]
  translationFixes: { id: number; ru: string }[]
  found: FoundIdiom[]
  journal: JournalEntry[]
  grammar: GrammarProgress[]
  days: DayLog[]
}

export async function exportBackup(database: AtlasDB = defaultDb, now = new Date()): Promise<Backup> {
  const [player, progress, islands, words, found, journal, grammar, days] = await Promise.all([
    database.player.get(1),
    database.progress.toArray(),
    database.islands.toArray(),
    database.words.toArray(),
    database.found.toArray(),
    database.journal.toArray(),
    database.grammar.toArray(),
    database.days.toArray(),
  ])
  const builtin = new Map(builtinDictionary.words.map((w) => [w.id, w.ru]))
  return {
    app: 'atlas-words',
    version: 1,
    exportedAt: now.toISOString(),
    player: player ?? DEFAULT_PLAYER,
    progress,
    islands: islands.filter((i) => i.archipelago > 0).map(({ id, unlocked, bossDefeated }) => ({ id, unlocked, bossDefeated })),
    customWords: words.filter((w) => w.custom),
    translationFixes: words.filter((w) => !w.custom && builtin.has(w.id) && builtin.get(w.id) !== w.ru).map((w) => ({ id: w.id, ru: w.ru })),
    found,
    journal,
    grammar,
    days,
  }
}

export function backupFileName(now = new Date()) {
  return `atlas-words-${now.toISOString().slice(0, 10)}.json`
}

/** Проверяет файл копии. Бросает понятную ошибку, если это не он. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Файл не похож на JSON')
  }
  const b = data as Partial<Backup>
  if (!b || b.app !== 'atlas-words') throw new Error('Это не резервная копия «Атласа слов»')
  if (b.version !== 1) throw new Error(`Неизвестная версия копии: ${String(b.version)}`)
  if (!Array.isArray(b.progress) || !b.player || typeof b.player.xp !== 'number') throw new Error('Копия повреждена')
  for (const p of b.progress) {
    if (typeof p?.wordId !== 'number' || typeof p.step !== 'number' || typeof p.dueAt !== 'number') throw new Error('Копия повреждена: прогресс')
  }
  return {
    ...b,
    islands: b.islands ?? [],
    customWords: b.customWords ?? [],
    translationFixes: b.translationFixes ?? [],
    found: b.found ?? [],
    journal: b.journal ?? [],
    grammar: b.grammar ?? [],
    days: b.days ?? [],
  } as Backup
}

/** Заменяет текущий прогресс прогрессом из копии. Словарь остаётся, свои слова и правки переводов возвращаются. */
export async function restoreBackup(backup: Backup, database: AtlasDB = defaultDb) {
  const tables = [database.progress, database.player, database.islands, database.words, database.found, database.journal, database.grammar, database.days]
  await database.transaction('rw', tables, async () => {
    if (backup.customWords.length && !(await database.islands.get(CUSTOM_ISLAND.id))) await database.islands.put(CUSTOM_ISLAND)
    await database.words.bulkPut(backup.customWords)
    for (const fix of backup.translationFixes) await database.words.update(fix.id, { ru: fix.ru })
    await database.progress.clear()
    await database.progress.bulkPut(backup.progress)
    await database.player.put({ ...DEFAULT_PLAYER, ...backup.player, id: 1 })
    for (const i of backup.islands) await database.islands.update(i.id, { unlocked: i.unlocked, bossDefeated: i.bossDefeated })
    await database.found.clear()
    await database.found.bulkPut(backup.found)
    await database.journal.clear()
    await database.journal.bulkPut(backup.journal)
    await database.grammar.clear()
    await database.grammar.bulkPut(backup.grammar)
    await database.days.clear()
    await database.days.bulkPut(backup.days)
  })
}

/** Скачать файл в браузере */
export function downloadJson(data: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
