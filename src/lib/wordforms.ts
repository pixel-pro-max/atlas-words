/** Неправильные формы частых слов: базовая форма → формы, которые тоже засчитываются. */
const IRREGULAR: Record<string, string[]> = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  have: ['has', 'had', 'having'],
  do: ['does', 'did', 'done', 'doing'],
  go: ['goes', 'went', 'gone'],
  eat: ['ate', 'eaten'],
  drink: ['drank', 'drunk'],
  buy: ['bought'],
  sell: ['sold'],
  pay: ['paid'],
  send: ['sent'],
  build: ['built'],
  sleep: ['slept'],
  leave: ['left'],
  drive: ['drove', 'driven'],
  fly: ['flew', 'flown', 'flies'],
  wake: ['woke', 'woken'],
  sit: ['sat'],
  cut: ['cut'],
  make: ['made'],
  take: ['took', 'taken'],
  get: ['got', 'gotten'],
  come: ['came'],
  see: ['saw', 'seen'],
  know: ['knew', 'known'],
  think: ['thought'],
  say: ['said'],
  tell: ['told'],
  give: ['gave', 'given'],
  find: ['found'],
  write: ['wrote', 'written'],
  read: ['read'],
  speak: ['spoke', 'spoken'],
  meet: ['met'],
  begin: ['began', 'begun'],
  run: ['ran'],
  bring: ['brought'],
  teach: ['taught'],
  catch: ['caught'],
  feel: ['felt'],
  keep: ['kept'],
  lose: ['lost'],
  win: ['won'],
  put: ['put'],
  set: ['set'],
  spend: ['spent'],
  stand: ['stood'],
  understand: ['understood'],
  forget: ['forgot', 'forgotten'],
  choose: ['chose', 'chosen'],
  break: ['broke', 'broken'],
  hold: ['held'],
  hear: ['heard'],
  lead: ['led'],
  mean: ['meant'],
  ride: ['rode', 'ridden'],
  rise: ['rose', 'risen'],
  swim: ['swam', 'swum'],
  wear: ['wore', 'worn'],
  child: ['children'],
  person: ['people'],
  man: ['men'],
  woman: ['women'],
  foot: ['feet'],
  tooth: ['teeth'],
  mouse: ['mice'],
  knife: ['knives'],
  shelf: ['shelves'],
  life: ['lives'],
  wife: ['wives'],
  leaf: ['leaves'],
  good: ['better', 'best'],
  bad: ['worse', 'worst'],
}

const VOWELS = 'aeiou'

/** Все формы слова, которые засчитываются как «использовал это слово». */
export function formsOf(word: string): Set<string> {
  const w = word.toLowerCase().trim()
  const forms = new Set<string>([w])
  if (w.includes(' ')) return forms
  const add = (s: string) => forms.add(s)
  add(w + 's')
  add(w + 'es')
  add(w + 'ed')
  add(w + 'ing')
  add(w + 'er')
  add(w + 'est')
  add(w + 'ly')
  add(w + "'s")
  if (w.endsWith('e')) {
    const stem = w.slice(0, -1)
    add(w + 'd')
    add(stem + 'ing')
    add(w + 'r')
    add(w + 'st')
  }
  if (w.endsWith('y') && w.length > 2 && !VOWELS.includes(w[w.length - 2])) {
    const stem = w.slice(0, -1)
    add(stem + 'ies')
    add(stem + 'ied')
    add(stem + 'ier')
    add(stem + 'iest')
    add(stem + 'ily')
  }
  // stop → stopped, sit → sitting, big → bigger
  const last = w[w.length - 1]
  if (w.length >= 3 && !VOWELS.includes(last) && !'wxy'.includes(last) && VOWELS.includes(w[w.length - 2]) && !VOWELS.includes(w[w.length - 3])) {
    add(w + last + 'ed')
    add(w + last + 'ing')
    add(w + last + 'er')
    add(w + last + 'est')
  }
  if (w.endsWith('ie')) add(w.slice(0, -2) + 'ying')
  for (const f of IRREGULAR[w] ?? []) add(f)
  return forms
}

/** Слова текста в нижнем регистре, без знаков препинания. */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().replace(/[’`]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? []).map((t) => t.replace(/'(s|re|ve|ll|d|m|t)$/, (m) => (m === "'s" ? m : '')))
}

/** Встречается ли слово (в любой форме) в тексте. Для выражений из нескольких слов ищется вся фраза. */
export function usesWord(text: string, word: string): boolean {
  const w = word.toLowerCase().trim()
  if (w.includes(' ')) return (' ' + tokenize(text).join(' ') + ' ').includes(' ' + tokenize(w).join(' ') + ' ')
  const forms = formsOf(w)
  return tokenize(text).some((t) => forms.has(t) || forms.has(t.replace(/'s$/, '')))
}

export function countWords(text: string) {
  return tokenize(text).length
}
