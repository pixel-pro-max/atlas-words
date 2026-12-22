export type Tab = 'home' | 'map' | 'grammar' | 'journal' | 'collection'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Главная', icon: 'M4 11 L12 4 L20 11 V20 H4 Z M10 20 V14 H14 V20' },
  { id: 'map', label: 'Карта', icon: 'M3 6 L9 4 L15 6 L21 4 V18 L15 20 L9 18 L3 20 Z M9 4 V18 M15 6 V20' },
  { id: 'grammar', label: 'Правила', icon: 'M4 5 H11 A2 2 0 0 1 12 7 V20 A2 2 0 0 0 10 18 H4 Z M20 5 H13 A2 2 0 0 0 12 7 V20 A2 2 0 0 1 14 18 H20 Z' },
  { id: 'journal', label: 'Дневник', icon: 'M15 4 L20 9 L9 20 H4 V15 Z M13 6 L18 11' },
  { id: 'collection', label: 'Коллекция', icon: 'M5 4 H19 V20 H5 Z M8 8 H16 M8 12 H16 M8 16 H12' },
]

export function TabBar({ active, onChange }: { active: Tab | null; onChange: (t: Tab) => void }) {
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 bg-paper border-t-2 border-ink"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Разделы"
    >
      <ul className="max-w-md mx-auto grid grid-cols-5">
        {TABS.map((t) => (
          <li key={t.id}>
            <button
              className={'w-full min-h-[60px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ' + (active === t.id ? '' : 'opacity-60')}
              onClick={() => onChange(t.id)}
              aria-current={active === t.id ? 'page' : undefined}
            >
              <span className={'rounded-lg px-2.5 py-0.5 ' + (active === t.id ? 'bg-sun border-2 border-ink' : 'border-2 border-transparent')}>
                <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="#17224F" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
                  <path d={t.icon} />
                </svg>
              </span>
              {t.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
