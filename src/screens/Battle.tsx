import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { db } from '../db'
import { Boss, type BossMood } from '../components/Boss'
import { SwipeCard } from '../components/SwipeCard'
import { TypeCard } from '../components/TypeCard'
import { buildQuestion } from '../lib/options'
import {
  ANSWER_TIME_MS, BOSS_HP, CRIT_STREAK, PLAYER_LIVES, XP_BOSS_WIN,
  answerBattle, bossName, currentWordId, defeatBoss, loadBossWords, modeForTurn, nextTurn,
  recordBattleAnswer, startBattle, type BattleState,
} from '../lib/boss'
import { XP_PER_CORRECT } from '../lib/training'
import type { Island, Word } from '../types'
import { grantIdiom, type Idiom } from '../lib/idioms'
import { IdiomCard } from '../components/IdiomCard'
import { LevelToast } from '../components/LevelToast'

interface Props {
  islandId: number
  onExit: (revealIslandId?: number) => void
  onTrain: () => void
}

/** В режиме разработки ?notimer отключает таймер — чтобы спокойно проверить бой */
const TIME_LIMIT =
  import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('notimer')
    ? undefined
    : ANSWER_TIME_MS

type Result = { kind: 'win'; unlocked: Island | null; idiom: Idiom | null } | { kind: 'lose' }

export function Battle({ islandId, onExit, onTrain }: Props) {
  const [island, setIsland] = useState<Island | null>(null)
  const [words, setWords] = useState<Word[]>([])
  const [pool, setPool] = useState<Word[]>([])
  const [battle, setBattle] = useState<BattleState | null>(null)
  const [mood, setMood] = useState<BossMood>('idle')
  const [hitKey, setHitKey] = useState(0)
  const [crit, setCrit] = useState(false)
  const [lifeKey, setLifeKey] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const battleRef = useRef<BattleState | null>(null)
  battleRef.current = battle

  useEffect(() => {
    let alive = true
    Promise.all([db.islands.get(islandId), loadBossWords(islandId), db.words.toArray()]).then(([isl, ws, all]) => {
      if (!alive) return
      setIsland(isl ?? null)
      setWords(ws)
      setPool(all)
      setBattle(startBattle(ws.map((w) => w.id)))
    })
    return () => {
      alive = false
    }
  }, [islandId])

  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words])
  const word = battle ? byId.get(currentWordId(battle)) : undefined
  const mode = battle ? modeForTurn(battle.turn) : 'swipe'
  const question = useMemo(
    () => (word && mode === 'swipe' && pool.length ? buildQuestion(word, pool) : null),
    // новый вопрос на каждый ход, даже если слово повторилось
    [word, mode, pool, battle?.turn],
  )

  const onAnswer = useCallback(
    (correct: boolean) => {
      const s = battleRef.current
      if (!s || s.outcome !== 'fight') return
      const id = currentWordId(s)
      const next = answerBattle(s, correct)
      battleRef.current = next
      setBattle(next)
      void recordBattleAnswer(id, correct)
      setHitKey((k) => k + 1)
      if (correct) {
        const isCrit = !!next.lastHit?.crit
        setCrit(isCrit)
        setMood(isCrit ? 'crit' : 'hit')
      } else {
        setCrit(false)
        setMood('happy')
        setLifeKey((k) => k + 1)
      }
    },
    [],
  )

  const onNext = useCallback(() => {
    const s = battleRef.current
    if (!s) return
    setCrit(false)
    if (s.outcome === 'win') {
      setMood('defeated')
      void defeatBoss(islandId).then(async (nextId) => {
        const idiom = await grantIdiom()
        setResult({ kind: 'win', unlocked: nextId ? ((await db.islands.get(nextId)) ?? null) : null, idiom })
      })
      return
    }
    if (s.outcome === 'lose') {
      setMood('happy')
      setResult({ kind: 'lose' })
      return
    }
    setMood('idle')
    setBattle(nextTurn(s))
  }, [islandId])

  if (!battle || !island) return <p className="p-8 text-center">Босс выходит из тумана…</p>

  const wrongWords = battle.wrongIds.map((id) => byId.get(id)).filter((w): w is Word => !!w)

  return (
    <div className="min-h-full px-4 py-4 max-w-md mx-auto flex flex-col gap-2 overflow-x-hidden">
      <LevelToast />
      <header className="flex items-center gap-3">
        <button className="btn btn-paper px-3" onClick={() => onExit()} aria-label="Сбежать с боя">←</button>
        <div className="flex-1 min-w-0">
          <p className="text-xs uppercase tracking-widest opacity-60 truncate">Босс острова «{island.name}»</p>
          <p className="font-display font-black text-lg leading-tight truncate">{bossName(islandId)}</p>
        </div>
      </header>

      <div className="flex gap-1" role="meter" aria-label="Здоровье босса" aria-valuemin={0} aria-valuemax={BOSS_HP} aria-valuenow={battle.hp}>
        {Array.from({ length: BOSS_HP }, (_, i) => (
          <div
            key={i}
            className={'flex-1 h-4 border-2 border-ink rounded-sm transition-colors duration-200 ' + (i < battle.hp ? 'bg-coral' : 'bg-card')}
          />
        ))}
      </div>
      <p className="text-xs text-right -mt-1 opacity-70">HP {battle.hp} / {BOSS_HP}</p>

      <div className="relative">
        <Boss islandId={islandId} words={words} erased={battle.erased} mood={mood} hitKey={hitKey} className="w-full max-h-[210px]" />
        {crit && (
          <div className="pop-in absolute top-2 right-2 bg-sun border-2 border-ink shadow-hard rounded-lg px-3 py-1 font-display font-black text-xl -rotate-6">
            КРИТ! −2
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex gap-1" aria-label={`Жизни: ${battle.lives} из ${PLAYER_LIVES}`}>
          {Array.from({ length: PLAYER_LIVES }, (_, i) => (
            <Heart key={i === battle.lives ? `lost-${lifeKey}` : i} full={i < battle.lives} lost={i === battle.lives && lifeKey > 0} />
          ))}
        </div>
        <div className="text-sm flex items-center gap-1" aria-label="Серия верных ответов">
          серия
          {Array.from({ length: CRIT_STREAK }, (_, i) => (
            <span key={i} className={'inline-block w-3 h-3 rounded-full border-2 border-ink ' + (i < battle.streak ? 'bg-sun' : 'bg-card')} />
          ))}
        </div>
      </div>

      <main className="flex-1 flex flex-col justify-start pt-1 pb-6">
        {!result && word && mode === 'swipe' && question && (
          <SwipeCard
            key={battle.turn}
            question={question}
            xpGain={XP_PER_CORRECT}
            onAnswer={onAnswer}
            onNext={onNext}
            timeLimitMs={TIME_LIMIT}
            compact
          />
        )}
        {!result && word && mode === 'type' && (
          <TypeCard
            key={battle.turn}
            word={word}
            xpGain={XP_PER_CORRECT}
            onAnswer={onAnswer}
            onNext={onNext}
            timeLimitMs={TIME_LIMIT}
            compact
          />
        )}

        {result?.kind === 'win' && (
          <div className="pop-in ink-box rounded-2xl bg-card p-6 flex flex-col gap-4 text-center relative">
            <div className="mx-auto -rotate-6 border-[5px] border-mint text-mint rounded-xl px-5 py-1 font-display font-black text-4xl">
              ПОБЕДА!
            </div>
            <p className="text-lg">
              Босс «{bossName(islandId)}» повержен. <b>+{XP_BOSS_WIN} XP</b>
            </p>
            {result.unlocked ? (
              <p>Остров «{result.unlocked.name}» проявляется на карте.</p>
            ) : (
              <p>Это был последний остров архипелага.</p>
            )}
            {result.idiom && (
              <div className="text-left">
                <p className="text-sm font-semibold mb-2">Трофей — редкая карточка:</p>
                <IdiomCard idiom={result.idiom} fresh />
              </div>
            )}
            <button className="btn btn-sun text-lg font-display font-black" onClick={() => onExit(result.unlocked?.id)}>
              На карту →
            </button>
          </div>
        )}

        {result?.kind === 'lose' && (
          <div className="pop-in ink-box rounded-2xl bg-card p-6 flex flex-col gap-4">
            <div className="mx-auto rotate-3 border-[5px] border-coral text-coral rounded-xl px-4 py-1 font-display font-black text-3xl text-center">
              БОСС УСТОЯЛ
            </div>
            <p>
              Ничего не сгорело. Слова с ошибками ушли в повторение — пройди их, и бой можно начать заново.
            </p>
            {wrongWords.length > 0 && (
              <ul className="flex flex-col gap-1">
                {wrongWords.map((w) => (
                  <li key={w.id} className="flex justify-between gap-3 border-b border-dashed border-ink/30 py-1">
                    <b lang="en">{w.en}</b>
                    <span>{w.ru}</span>
                  </li>
                ))}
              </ul>
            )}
            <button className="btn btn-sun text-lg" onClick={onTrain}>К повторению</button>
            <button className="btn btn-paper" onClick={() => onExit()}>На карту</button>
          </div>
        )}
      </main>
    </div>
  )
}

function Heart({ full, lost }: { full: boolean; lost: boolean }) {
  return (
    <svg viewBox="0 0 24 22" className={'w-7 h-7 ' + (lost ? 'life-lost' : '')} aria-hidden>
      <path
        d="M12 20 C4 14 1 10 1 6.5 A5 5 0 0 1 12 4 A5 5 0 0 1 23 6.5 C23 10 20 14 12 20Z"
        fill={full ? '#FF6B54' : '#FBF7EE'}
        stroke="#17224F"
        strokeWidth={2}
      />
      {!full && <path d="M6 5 L18 17" stroke="#17224F" strokeWidth={2} />}
    </svg>
  )
}
