import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { getOverview } from '../lib/training'
import { formatWait } from '../lib/srs'
import { getIslandStatuses } from '../lib/boss'
import { levelProgress } from '../lib/player'
import { DailyQuests } from '../components/DailyQuests'
import type { Quest } from '../lib/quests'

interface Props {
  onTrain: () => void
  onMap: () => void
  onPlacement: () => void
  onSettings: () => void
  onQuest: (id: Quest['id']) => void
}

export function Home({ onTrain, onMap, onPlacement, onSettings, onQuest }: Props) {
  // Раз в 30 секунд пересчитываем, сколько слов «созрело»
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 30_000)
    return () => clearInterval(t)
  }, [])

  const stats = useLiveQuery(async () => {
    const [overview, player, islands, words, statuses] = await Promise.all([
      getOverview(),
      db.player.get(1),
      db.islands.orderBy('order').filter((i) => i.archipelago > 0).toArray(),
      db.words.count(),
      getIslandStatuses(),
    ])
    return { overview, player, islands, words, statuses }
  }, [tick])

  const o = stats?.overview
  const lp = levelProgress(stats?.player?.xp ?? 0)
  const ready = (o?.dueNow ?? 0) + (o?.newLeftToday ?? 0)

  return (
    <div className="min-h-full px-5 py-8 max-w-md mx-auto flex flex-col gap-6 pb-28">
      <header className="flex items-end justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] opacity-60">Экспедиция</p>
          <h1 className="font-display font-black text-3xl leading-none mt-1">Атлас слов</h1>
        </div>
        <div className="flex items-start gap-2">
        <div className="flex flex-col items-end gap-1" aria-label={`Уровень ${lp.level}, ${stats?.player?.xp ?? 0} XP`}>
          <div className="ink-box rounded-full bg-sun px-3 py-1 font-display font-black text-sm">ур. {lp.level}</div>
          <div className="w-24 h-2.5 rounded-full border-2 border-ink bg-card overflow-hidden" title={`${lp.current} / ${lp.need} XP до следующего уровня`}>
            <div className="h-full bg-sun" style={{ width: `${lp.ratio * 100}%` }} />
          </div>
          <span className="text-[11px] opacity-70">{stats?.player?.xp ?? 0} XP</span>
        </div>
        <button className="btn btn-paper px-2.5" onClick={onSettings} aria-label="Настройки">
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#17224F" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="3.5" />
            <path d="M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M5 5 L7 7 M17 17 L19 19 M5 19 L7 17 M17 7 L19 5" />
          </svg>
        </button>
        </div>
      </header>

      {stats && stats.overview.seen === 0 && (
        <section className="rounded-2xl border-2 border-dashed border-ink p-4 flex flex-col gap-2">
          <p className="font-semibold">Уже знаешь английский?</p>
          <p className="text-sm opacity-75">Короткий тест отметит знакомые слова, чтобы не учить их заново.</p>
          <button className="btn btn-paper" onClick={onPlacement}>Пройти стартовый тест</button>
        </section>
      )}

      <section className="ink-box rounded-2xl bg-card p-5">
        <p className="text-sm opacity-70">Ждут повторения</p>
        <p className="font-display font-black text-6xl leading-none my-1">{o?.dueNow ?? '…'}</p>
        <p>
          новых на сегодня: <b>{o?.newLeftToday ?? 0}</b>
        </p>
        {ready === 0 && o?.nextDueAt && (
          <p className="text-sm opacity-70 mt-1">Следующее повторение {formatWait(o.nextDueAt - Date.now())}</p>
        )}
        <button
          className="btn btn-sun w-full mt-5 text-lg font-display font-black disabled:opacity-50"
          onClick={onTrain}
          disabled={ready === 0}
        >
          {ready === 0 ? 'Пока всё' : 'Тренировка →'}
        </button>
      </section>

      <DailyQuests tick={tick} onQuest={onQuest} />

      <section className="grid grid-cols-3 gap-3 text-center">
        <Stat label="встречено" value={o?.seen} />
        <Stat label="выучено" value={o?.learned} />
        <Stat label="в словаре" value={stats?.words} />
      </section>

      <button className="ink-box rounded-2xl bg-card p-4 text-left flex items-center justify-between gap-3 min-h-[72px] active:translate-x-[3px] active:translate-y-[3px] transition-transform" onClick={onMap}>
        <span>
          <span className="block font-display font-black text-lg">Карта</span>
          <span className="block text-sm opacity-70">
            открыто островов: {stats?.islands.filter((i) => i.unlocked).length ?? 0} из {stats?.islands.length ?? 0}
          </span>
        </span>
        {stats?.statuses.some((s) => s.bossAvailable && !s.bossDefeated) ? (
          <span className="bg-coral border-2 border-ink rounded-lg px-2 py-1 font-display font-black text-sm -rotate-3">Босс ждёт!</span>
        ) : (
          <span className="text-2xl" aria-hidden>→</span>
        )}
      </button>
    </div>
  )
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="ink-box rounded-xl bg-card p-2">
      <p className="font-display font-black text-xl">{value ?? '…'}</p>
      <p className="text-xs opacity-70">{label}</p>
    </div>
  )
}
