export type PartOfSpeech = 'noun' | 'verb' | 'adj' | 'adv' | 'other'

export interface Word {
  id: number
  en: string
  ru: string
  example: string
  partOfSpeech: PartOfSpeech
  islandId: number
  /** Место по частоте: меньше — чаще встречается */
  rank: number
  /** en-слова, которые нельзя подставлять как неверный вариант */
  synonyms?: string[]
  /** Слово добавлено пользователем через импорт */
  custom?: boolean
}

export interface Progress {
  wordId: number
  step: number
  dueAt: number
  correct: number
  wrong: number
  /** Когда слово впервые показано — для лимита новых слов в день */
  firstSeenAt?: number
  lastAnswerAt?: number
  /** Отмечено «Уже знаю» */
  known?: boolean
}

export interface Island {
  id: number
  name: string
  order: number
  archipelago: number
  unlocked: boolean
  bossDefeated: boolean
}

export interface Player {
  id: 1
  xp: number
  level: number
  newPerDay: number
}

export interface FoundIdiom {
  idiomId: number
  foundAt: number
}
