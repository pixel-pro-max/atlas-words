import Dexie, { type Table } from 'dexie'
import type { DayLog, FoundIdiom, GrammarProgress, Island, JournalEntry, Player, Progress, Word } from './types'
import { builtinDictionary } from './data/dictionary'

export class AtlasDB extends Dexie {
  words!: Table<Word, number>
  progress!: Table<Progress, number>
  islands!: Table<Island, number>
  player!: Table<Player, number>
  found!: Table<FoundIdiom, number>
  journal!: Table<JournalEntry, number>
  grammar!: Table<GrammarProgress, number>
  days!: Table<DayLog, string>

  constructor(name = 'atlas-words') {
    super(name)
    this.version(1).stores({
      words: 'id, islandId, rank, partOfSpeech, en',
      progress: 'wordId, step, dueAt',
      islands: 'id, order',
      player: 'id',
    })
    // v2: найденные редкие карточки-идиомы
    this.version(2).stores({
      found: 'idiomId, foundAt',
    })
    // v3: дневник, грамматика, задания дня
    this.version(3).stores({
      journal: '++id, createdAt',
      grammar: 'lessonId, dueAt',
      days: 'day',
    })
  }
}

export const db = new AtlasDB()

export const DEFAULT_PLAYER: Player = { id: 1, xp: 0, level: 1, newPerDay: 5 }

/** Загружает встроенный словарь при первом запуске. Прогресс не трогает. */
export async function ensureSeeded(database: AtlasDB = db) {
  await database.transaction('rw', database.words, database.islands, database.player, async () => {
    if ((await database.words.count()) === 0) {
      await database.words.bulkPut(builtinDictionary.words)
    }
    if ((await database.islands.count()) === 0) {
      await database.islands.bulkPut(builtinDictionary.islands)
    }
    if (!(await database.player.get(1))) {
      await database.player.put(DEFAULT_PLAYER)
    }
  })
}
