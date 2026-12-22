import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { prepareIslandForBoss } from '../lib/devtools'
import {
  addCustomWords, backupFileName, downloadJson, exportBackup, parseBackup, parseWordList, restoreBackup, type Backup,
} from '../lib/backup'

const MIN = 1
const MAX = 30

export function Settings({ onPlacement, onBack }: { onPlacement: () => void; onBack?: () => void }) {
  const player = useLiveQuery(() => db.player.get(1))
  const customCount = useLiveQuery(() => db.words.filter((w) => !!w.custom).count(), [], 0)
  const n = player?.newPerDay ?? 5
  const set = (v: number) => db.player.update(1, { newPerDay: Math.min(MAX, Math.max(MIN, v)) })
  const [devMsg, setDevMsg] = useState('')

  return (
    <div className="min-h-full px-5 py-6 max-w-md mx-auto flex flex-col gap-5 pb-28">
      <header className="flex items-start gap-3">
        {onBack && <button className="btn btn-paper px-3" onClick={onBack} aria-label="На главную">←</button>}
        <div>
        <p className="text-xs uppercase tracking-[0.3em] opacity-60">Снаряжение</p>
        <h1 className="font-display font-black text-3xl leading-none mt-1">Настройки</h1>
        </div>
      </header>

      <section className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-3">
        <h2 className="font-semibold">Новых слов в день</h2>
        <div className="flex items-center justify-between gap-3">
          <button className="btn btn-paper text-2xl w-14" onClick={() => set(n - 1)} disabled={n <= MIN} aria-label="Меньше">−</button>
          <output className="font-display font-black text-4xl" aria-live="polite">{n}</output>
          <button className="btn btn-paper text-2xl w-14" onClick={() => set(n + 1)} disabled={n >= MAX} aria-label="Больше">+</button>
        </div>
        <p className="text-sm opacity-70">
          При {n} в день 3000 слов займут примерно {Math.ceil(3000 / n)} дней. Повторения не ограничены.
        </p>
      </section>

      <section className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-3">
        <h2 className="font-semibold">Стартовый тест</h2>
        <p className="text-sm opacity-70">20 слов с выбором из четырёх. Угаданные сразу уходят на проверку через 60 дней.</p>
        <button className="btn btn-sun" onClick={onPlacement}>Пройти тест</button>
      </section>

      <CustomWords count={customCount} />
      <BackupSection />

      {import.meta.env.DEV && (
        <section className="rounded-2xl border-2 border-dashed border-ink p-5 flex flex-col gap-3">
          <h2 className="font-semibold">Для проверки (только в режиме разработки)</h2>
          <button
            className="btn btn-paper"
            onClick={async () => {
              const name = await prepareIslandForBoss()
              setDevMsg(name ? `Остров «${name}» готов к бою с боссом` : 'Нет открытого острова с непобеждённым боссом')
            }}
          >
            Поднять слова открытого острова до ступени 2
          </button>
          {devMsg && <p role="status">{devMsg}</p>}
        </section>
      )}
    </div>
  )
}

function CustomWords({ count }: { count: number }) {
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const add = async (source: string) => {
    const { words, errors } = parseWordList(source)
    if (!words.length) {
      setMsg(errors[0] ?? 'Нечего добавлять')
      return
    }
    const { added, skipped } = await addCustomWords(words)
    setMsg(
      `Добавлено: ${added}` + (skipped ? `, уже были: ${skipped}` : '') + (errors.length ? `, не разобрано строк: ${errors.length}` : ''),
    )
    if (added) setText('')
  }

  return (
    <section className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-3">
      <h2 className="font-semibold">Свои слова {count > 0 && <span className="opacity-60">· {count}</span>}</h2>
      <p className="text-sm opacity-70">
        По строке на слово: <code className="bg-paper px-1 rounded">слово ; перевод ; пример</code>. Свои слова идут в изучение раньше словаря.
      </p>
      <textarea
        className="min-h-[110px] rounded-xl border-2 border-ink bg-white p-3 text-base font-body"
        placeholder={'sunrise ; рассвет ; We woke up before sunrise.\nbrave ; смелый'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Список своих слов"
        lang="en"
        spellCheck={false}
      />
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-sun" onClick={() => add(text)} disabled={!text.trim()}>Добавить</button>
        <button className="btn btn-paper" onClick={() => fileRef.current?.click()}>Из файла</button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".txt,.csv,.tsv,.json,text/plain,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) await add(await f.text())
        }}
      />
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </section>
  )
}

function BackupSection() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [msg, setMsg] = useState('')

  return (
    <section className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-3">
      <h2 className="font-semibold">Резервная копия</h2>
      <p className="text-sm opacity-70">
        Прогресс хранится только на этом устройстве. Сохраняй копию в файл, чтобы не потерять его или перенести на другой телефон.
      </p>
      <button
        className="btn btn-sun"
        onClick={async () => {
          downloadJson(await exportBackup(), backupFileName())
          setMsg('Файл с прогрессом сохранён')
        }}
      >
        Сохранить прогресс в файл
      </button>
      <button className="btn btn-paper" onClick={() => fileRef.current?.click()}>Восстановить из файла</button>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            setPending(parseBackup(await f.text()))
            setMsg('')
          } catch (err) {
            setPending(null)
            setMsg((err as Error).message)
          }
        }}
      />
      {pending && (
        <div className="rounded-xl border-2 border-coral bg-coral/10 p-3 flex flex-col gap-2" role="alertdialog" aria-label="Подтверждение">
          <p className="text-sm">
            Копия от {new Date(pending.exportedAt).toLocaleString('ru-RU')}: {pending.progress.length} слов с прогрессом,{' '}
            {pending.player.xp} XP. Текущий прогресс будет заменён.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-paper" onClick={() => setPending(null)}>Отмена</button>
            <button
              className="btn bg-coral"
              onClick={async () => {
                await restoreBackup(pending)
                setPending(null)
                setMsg('Прогресс восстановлен')
              }}
            >
              Заменить
            </button>
          </div>
        </div>
      )}
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </section>
  )
}
