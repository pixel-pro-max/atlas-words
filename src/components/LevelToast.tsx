import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { vibrate } from '../lib/feedback'

/** Всплывает «Уровень N!», когда уровень игрока растёт. */
export function LevelToast() {
  const level = useLiveQuery(() => db.player.get(1).then((p) => p?.level ?? 1))
  const prev = useRef<number | undefined>(undefined)
  const [shown, setShown] = useState<number | null>(null)

  useEffect(() => {
    if (level === undefined) return
    if (prev.current !== undefined && level > prev.current) {
      setShown(level)
      vibrate([30, 40, 30])
      const t = window.setTimeout(() => setShown(null), 2200)
      prev.current = level
      return () => clearTimeout(t)
    }
    prev.current = level
  }, [level])

  if (!shown) return null
  return (
    <div className="fixed top-4 left-0 right-0 z-40 flex justify-center pointer-events-none" role="status">
      <div className="pop-in bg-sun border-2 border-ink shadow-hard rounded-xl px-4 py-2 font-display font-black text-lg -rotate-2">
        Уровень {shown}!
      </div>
    </div>
  )
}
