import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { claimChest, getDaily, CHEST_XP, type Quest } from '../lib/quests'
import { IdiomCard } from './IdiomCard'
import type { Idiom } from '../lib/idioms'
import { vibrate } from '../lib/feedback'

interface Props {
  tick: number
  onQuest: (id: Quest['id']) => void
}

/** Три задания дня и сундук за них. Пропуск дня ничего не отнимает. */
export function DailyQuests({ tick, onQuest }: Props) {
  const state = useLiveQuery(() => getDaily(), [tick])
  const [opened, setOpened] = useState<null | { xp: number; idiom: Idiom | null }>(null)
  if (!state) return null
  const doneCount = state.quests.filter((q) => q.done).length

  return (
    <section className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display font-black text-lg">Задания дня</h2>
        <span className="text-sm opacity-70">{doneCount} / 3</span>
      </div>
      <ul className="flex flex-col gap-2">
        {state.quests.map((q) => (
          <li key={q.id}>
            <button
              className={'w-full flex items-center gap-3 rounded-xl border-2 border-ink px-3 py-2 min-h-[56px] text-left ' + (q.done ? 'bg-mint/30' : 'bg-paper')}
              onClick={() => onQuest(q.id)}
            >
              <span className={'shrink-0 w-8 h-8 rounded-full border-2 border-ink flex items-center justify-center font-black ' + (q.done ? 'bg-mint' : 'bg-card')} aria-hidden>
                {q.done ? '✓' : q.id === 'cards' ? '▦' : q.id === 'grammar' ? '¶' : '✎'}
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{q.title}{q.done && <span className="sr-only"> — выполнено</span>}</span>
                <span className="block text-sm opacity-70">{q.hint}</span>
              </span>
              {q.goal > 1 && !q.done && <span className="text-sm font-semibold">{q.progress}/{q.goal}</span>}
              {!q.done && <span aria-hidden>→</span>}
            </button>
          </li>
        ))}
      </ul>

      {state.chestClaimed ? (
        <p className="text-sm text-center opacity-70 py-1">Сундук дня открыт. Завтра будет новый.</p>
      ) : (
        <button
          className={'btn text-lg font-display font-black ' + (state.allDone ? 'btn-sun pop-in' : 'btn-paper opacity-60')}
          disabled={!state.allDone}
          onClick={async () => {
            const r = await claimChest()
            if (r) {
              vibrate([30, 50, 30, 50, 60])
              setOpened(r)
            }
          }}
        >
          {state.allDone ? 'Открыть сундук ✦' : `Сундук: +${CHEST_XP} XP и идиома`}
        </button>
      )}

      <div className="flex justify-between pt-1" aria-label={`Дней в экспедиции: ${state.activeDays}`}>
        {state.week.map((d) => (
          <div key={d.day} className="flex flex-col items-center gap-1">
            <span
              className={
                'w-8 h-8 rounded-full flex items-center justify-center text-xs font-black ' +
                (d.active ? 'bg-sun border-2 border-ink -rotate-12' : 'border-2 border-dashed border-ink/30') +
                (d.today ? ' ring-2 ring-offset-2 ring-ink/40 ring-offset-card' : '')
              }
              aria-label={`${d.label}${d.active ? ', занимался' : ''}`}
            >
              {d.active ? '✓' : ''}
            </span>
            <span className={'text-[11px] ' + (d.today ? 'font-bold' : 'opacity-60')}>{d.label}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-center opacity-60 -mt-1">Дней в экспедиции: {state.activeDays}. Пропуски не сгорают — просто продолжай.</p>

      {opened && (
        <div className="fixed inset-0 z-40 bg-ink/75 flex items-center justify-center p-5" role="dialog" aria-label="Сундук дня">
          <div className="w-full max-w-sm flex flex-col gap-4">
            <p className="pop-in text-center font-display font-black text-3xl text-paper drop-shadow-[2px_2px_0_#17224F]">+{opened.xp} XP</p>
            {opened.idiom ? (
              <>
                <p className="text-center font-display font-black text-xl text-paper drop-shadow-[2px_2px_0_#17224F]">и редкая идиома!</p>
                <IdiomCard idiom={opened.idiom} fresh />
              </>
            ) : (
              <p className="text-center text-paper font-semibold">Все идиомы уже собраны — ты легенда.</p>
            )}
            <button className="btn btn-sun text-lg" onClick={() => setOpened(null)} autoFocus>
              Забрать
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
