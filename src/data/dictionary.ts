import type { Island, PartOfSpeech, Word } from '../types'
import archipelago1 from './archipelago-1.json'

interface RawWord {
  en: string
  ru: string
  pos: string
  example: string
  syn?: string[]
}
interface RawArchipelago {
  archipelago: number
  name: string
  islands: { id: number; name: string; words: RawWord[] }[]
}

/** Превращает JSON архипелага в записи Word и Island. Ранг идёт по порядку слов в файле. */
export function parseArchipelago(raw: RawArchipelago, startRank = 1) {
  const words: Word[] = []
  const islands: Island[] = []
  let rank = startRank
  raw.islands.forEach((isl, i) => {
    islands.push({
      id: isl.id,
      name: isl.name,
      order: isl.id,
      archipelago: raw.archipelago,
      unlocked: isl.id === 1 && i === 0,
      bossDefeated: false,
    })
    for (const w of isl.words) {
      words.push({
        id: rank,
        en: w.en,
        ru: w.ru,
        example: w.example,
        partOfSpeech: w.pos as PartOfSpeech,
        islandId: isl.id,
        rank,
        synonyms: w.syn,
      })
      rank++
    }
  })
  return { words, islands }
}

export const builtinDictionary = parseArchipelago(archipelago1 as RawArchipelago)
