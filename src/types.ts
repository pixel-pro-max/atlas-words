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
  /** Сколько раз слово использовано в дневнике */
  written?: number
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

export interface JournalEntry {
  id?: number
  createdAt: number
  prompt: string
  text: string
  /** Слова задания */
  wordIds: number[]
  /** Какие из них реально встретились в тексте */
  usedWordIds: number[]
  /** Урок грамматики, правило которого применено в тексте */
  grammarLessonId?: number | null
  xp: number
}

export interface GrammarProgress {
  lessonId: number
  /** Лучший результат: 1–3 звезды */
  stars: number
  /** Ступень повторения правила */
  step: number
  dueAt: number
  completions: number
  lastAt: number
}

export interface DayLog {
  /** Учебный день, YYYY-MM-DD */
  day: string
  /** Ответов на карточки за день */
  answers: number
  grammarSessions: number
  chestClaimed: boolean
}
