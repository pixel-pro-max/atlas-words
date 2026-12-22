import type { Idiom } from '../lib/idioms'

export function IdiomCard({ idiom, locked, fresh }: { idiom: Idiom; locked?: boolean; fresh?: boolean }) {
  if (locked) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-ink/50 p-4 min-h-[88px] flex items-center justify-center hatch opacity-40" aria-label="Не найдена">
        <span className="bg-paper px-3 py-1 rounded font-display font-black">?</span>
      </div>
    )
  }
  return (
    <div className={'relative rounded-2xl border-[3px] border-sun bg-card p-4 shadow-[0_0_0_2px_#17224F,5px_5px_0_2px_#17224F] ' + (fresh ? 'pop-in' : '')}>
      <span className="absolute -top-3 right-3 bg-sun border-2 border-ink rounded-md px-2 text-[10px] font-display font-black uppercase tracking-wider rotate-3">
        редкая
      </span>
      <p className="font-display font-black text-xl leading-tight" lang="en">{idiom.en}</p>
      <p className="font-semibold mt-1">{idiom.ru}</p>
      <p className="italic text-sm opacity-75 mt-2" lang="en">«{idiom.example}»</p>
    </div>
  )
}
