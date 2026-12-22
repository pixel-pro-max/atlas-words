export type Tab = 'home' | 'map' | 'collection' | 'settings'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Главная', icon: 'M4 11 L12 4 L20 11 V20 H4 Z M10 20 V14 H14 V20' },
  { id: 'map', label: 'Карта', icon: 'M3 6 L9 4 L15 6 L21 4 V18 L15 20 L9 18 L3 20 Z M9 4 V18 M15 6 V20' },
  { id: 'collection', label: 'Коллекция', icon: 'M5 4 H19 V20 H5 Z M8 8 H16 M8 12 H16 M8 16 H12' },
  { id: 'settings', label: 'Настройки', icon: 'M12 8 A4 4 0 1 0 12.01 8 M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M5 5 L7 7 M17 17 L19 19 M5 19 L7 17 M17 7 L19 5' },
]

export function TabBar({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 bg-paper border-t-2 border-ink"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Разделы"
    >
      <ul className="max-w-md mx-auto grid grid-cols-4">
        {TABS.map((t) => (
          <li key={t.id}>
            <button
              className={'w-full min-h-[60px] flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ' + (active === t.id ? '' : 'opacity-60')}
              onClick={() => onChange(t.id)}
              aria-current={active === t.id ? 'page' : undefined}
            >
              <span className={'rounded-lg px-3 py-0.5 ' + (active === t.id ? 'bg-sun border-2 border-ink' : 'border-2 border-transparent')}>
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
