import { useEffect, useMemo, useRef, useState } from 'react'
import { checkExercise, type Exercise } from '../lib/grammar'
import { shuffle } from '../lib/random'
import { vibrate } from '../lib/feedback'
import { Stamp } from './CardParts'

interface Props {
  exercise: Exercise
  /** Вызывается после того, как пользователь увидел итог и нажал «Дальше» (или сразу после верного ответа) */
  onDone: (correct: boolean) => void
}

type Result = null | { correct: boolean; given: string }

/** Предложение с пропуском: ___ заменяется на «слот» с ответом. */
function Gap({ q, fill, state }: { q: string; fill: string; state: 'empty' | 'ok' | 'bad' | 'filled' }) {
  const [before, after] = q.split('___')
  const cls =
    state === 'ok' ? 'bg-mint/25 border-mint' : state === 'bad' ? 'bg-coral/20 border-coral line-through' : state === 'filled' ? 'bg-sun/40 border-ink' : 'border-ink/50 border-dashed'
  return (
    <p className="font-display font-bold text-xl leading-relaxed" lang="en">
      {before}
      <span className={`inline-block min-w-[3.5rem] px-2 mx-0.5 border-b-[3px] rounded-t text-center ${cls}`}>{fill || '\u00a0'}</span>
      {after}
    </p>
  )
}

export function ExerciseCard({ exercise, onDone }: Props) {
  const [result, setResult] = useState<Result>(null)
  const [typed, setTyped] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)
  // Для «собери предложение»: индексы плиток в порядке выбора
  const bank = useMemo(() => {
    const tiles = (exercise.tiles ?? []).map((t, i) => ({ t, i }))
    let s = shuffle(tiles)
    // перемешанный порядок не должен совпадать с ответом
    for (let k = 0; k < 5 && tiles.length > 1 && s.every((x, j) => x.i === j); k++) s = shuffle(tiles)
    return s
  }, [exercise])
  const [picked, setPicked] = useState<number[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (exercise.type === 'type') inputRef.current?.focus()
  }, [exercise])
  useEffect(() => {
    if (result && !result.correct) nextRef.current?.focus()
  }, [result])

  const submit = (given: string) => {
    if (result) return
    const correct = checkExercise(exercise, given)
    setResult({ correct, given })
    vibrate(correct ? 20 : [40, 60, 40])
    if (correct) window.setTimeout(() => onDone(true), 750)
  }

  const orderText = picked.map((i) => exercise.tiles![i]).join(' ')
  const answerShown = exercise.answers[0]
  const state = result ? (result.correct ? 'ok' : 'bad') : 'filled'

  return (
    <div className={'relative ink-box rounded-2xl bg-card p-5 flex flex-col gap-5 ' + (result?.correct ? 'flash-mint' : '')}>
      <p className="text-xs uppercase tracking-widest opacity-60">
        {exercise.type === 'choice' ? 'Выбери' : exercise.type === 'type' ? 'Впиши слово' : 'Собери предложение'}
      </p>

      {exercise.type !== 'order' && exercise.q && (
        <Gap q={exercise.q} fill={exercise.type === 'choice' ? chosen ?? '' : result ? result.given : typed} state={chosen || typed || result ? state : 'empty'} />
      )}
      {exercise.ru && <p className="opacity-75 -mt-3">{exercise.ru}</p>}

      {exercise.type === 'choice' && (
        <div className="grid grid-cols-1 gap-2.5" role="group" aria-label="Варианты">
          {exercise.options!.map((o) => {
            const isChosen = chosen === o
            const isAnswer = result && exercise.answers.includes(o)
            return (
              <button
                key={o}
                className={
                  'btn text-lg font-display font-bold text-left ' +
                  (result && isAnswer ? 'bg-mint/40' : result && isChosen ? 'bg-coral/40' : 'btn-paper')
                }
                disabled={!!result}
                onClick={() => {
                  setChosen(o)
                  submit(o)
                }}
                lang="en"
              >
                {o}
                {result && isAnswer && <span className="float-right text-base">✓ верно</span>}
                {result && isChosen && !isAnswer && <span className="float-right text-base">✗</span>}
              </button>
            )
          })}
        </div>
      )}

      {exercise.type === 'type' && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (typed.trim()) submit(typed)
          }}
        >
          <input
            ref={inputRef}
            className="flex-1 min-w-0 min-h-[48px] rounded-xl border-2 border-ink bg-paper px-3 text-lg font-display font-bold"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={!!result}
            lang="en"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            aria-label="Ответ"
            placeholder="…"
          />
          <button className="btn btn-sun font-display font-black" disabled={!!result || !typed.trim()}>
            OK
          </button>
        </form>
      )}

      {exercise.type === 'order' && (
        <>
          <div
            className={
              'min-h-[64px] rounded-xl border-2 p-2 flex flex-wrap gap-2 items-start ' +
              (result ? (result.correct ? 'border-mint bg-mint/15' : 'border-coral bg-coral/10') : 'border-dashed border-ink/50')
            }
            aria-label="Твоё предложение"
          >
            {picked.length === 0 && <span className="opacity-50 p-1.5 text-sm">Нажимай на слова по порядку</span>}
            {picked.map((i, j) => (
              <button
                key={`${i}-${j}`}
                className="btn btn-paper py-1.5 px-3 font-display font-bold"
                disabled={!!result}
                onClick={() => setPicked((p) => p.filter((x) => x !== i))}
                lang="en"
              >
                {exercise.tiles![i]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Слова">
            {bank.map(({ t, i }) => (
              <button
                key={i}
                className={'btn btn-paper py-1.5 px-3 font-display font-bold ' + (picked.includes(i) ? 'invisible' : '')}
                disabled={!!result || picked.includes(i)}
                onClick={() => setPicked((p) => [...p, i])}
                lang="en"
              >
                {t}
              </button>
            ))}
          </div>
          {!result && (
            <button className="btn btn-sun font-display font-black text-lg" disabled={picked.length !== bank.length} onClick={() => submit(orderText)}>
              Проверить
            </button>
          )}
        </>
      )}

      {result?.correct && <Stamp color="mint" text="ЕСТЬ!" />}

      {result && !result.correct && (
        <div className="rounded-xl border-2 border-coral bg-coral/10 p-3 flex flex-col gap-2" role="alert">
          <p className="font-display font-black text-coral text-lg">МИМО</p>
          <p>
            Правильно: <b lang="en" className="font-display">{exercise.type === 'order' ? answerShown : answerShown}</b>
          </p>
          <p className="text-sm">{exercise.why}</p>
          <button ref={nextRef} className="btn btn-paper" onClick={() => onDone(false)}>
            Понятно, дальше
          </button>
        </div>
      )}
      {result?.correct && <p className="text-sm text-center opacity-80">{exercise.why}</p>}
    </div>
  )
}
