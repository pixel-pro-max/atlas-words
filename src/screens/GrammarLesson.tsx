import { useEffect, useMemo, useState } from 'react'
import { ExerciseCard } from '../components/ExerciseCard'
import { LevelToast } from '../components/LevelToast'
import {
  buildReview,
  completeLesson,
  completeReview,
  dueLessons,
  LESSONS,
  lessonById,
  starsFor,
  XP_LESSON_DONE,
  XP_REVIEW_DONE,
  type Exercise,
  type Lesson,
} from '../lib/grammar'
import { shuffle } from '../lib/random'

type Props =
  | { mode: 'lesson'; lessonId: number; onExit: () => void; onLesson: (id: number) => void }
  | { mode: 'review'; onExit: () => void; onLesson?: undefined; lessonId?: undefined }

interface Finished {
  mistakes: number
  stars: number
  xp: number
  wrong: Exercise[]
}

export function GrammarLesson(props: Props) {
  const lesson = props.mode === 'lesson' ? lessonById(props.lessonId) : undefined
  const [phase, setPhase] = useState<'theory' | 'practice' | 'done'>(props.mode === 'lesson' ? 'theory' : 'practice')
  const [queue, setQueue] = useState<Exercise[] | null>(null)
  const [pos, setPos] = useState(0)
  const [mistakes, setMistakes] = useState<Exercise[]>([])
  const [combo, setCombo] = useState(0)
  const [finished, setFinished] = useState<Finished | null>(null)

  useEffect(() => {
    if (props.mode === 'lesson') setQueue(lesson ? shuffleKeepOrderLast(lesson.exercises) : [])
    else void dueLessons().then((ids) => setQueue(buildReview(ids)))
  }, [props.mode, lesson])

  // Сколько упражнений нужно решить верно: каждое по разу
  const total = useMemo(() => new Set(queue?.map((e) => e.id)).size, [queue])
  const solved = queue ? pos - mistakes.length : 0
  const current = queue?.[pos]

  const finish = async (wrong: Exercise[]) => {
    const n = wrong.length
    if (props.mode === 'lesson' && lesson) {
      const r = await completeLesson(lesson.id, n)
      setFinished({ mistakes: n, stars: r.stars, xp: XP_LESSON_DONE, wrong })
    } else {
      const byLesson = new Map<number, number>()
      for (const e of queue ?? []) byLesson.set(e.lessonId, byLesson.get(e.lessonId) ?? 0)
      for (const e of wrong) byLesson.set(e.lessonId, (byLesson.get(e.lessonId) ?? 0) + 1)
      await completeReview(byLesson)
      setFinished({ mistakes: n, stars: starsFor(n), xp: XP_REVIEW_DONE, wrong })
    }
    setPhase('done')
  }

  const onDone = (correct: boolean) => {
    if (!queue || !current) return
    let q = queue
    let wrong = mistakes
    if (correct) setCombo((c) => c + 1)
    else {
      setCombo(0)
      wrong = [...mistakes, current]
      setMistakes(wrong)
      // ошибка возвращается в конец — пройти всё верно хотя бы раз
      q = [...queue, current]
      setQueue(q)
    }
    if (pos + 1 >= q.length) void finish(wrong)
    else setPos(pos + 1)
  }

  const title = lesson ? lesson.title : 'Разминка правил'

  return (
    <div className="min-h-full px-5 py-5 max-w-md mx-auto flex flex-col gap-5 overflow-x-hidden">
      <LevelToast />
      <header className="flex items-center gap-3">
        <button className="btn btn-paper px-3" onClick={props.onExit} aria-label="К тропе">←</button>
        <div className="flex-1 min-w-0">
          <p className="font-display font-bold truncate" lang="en">{title}</p>
          {phase === 'practice' && total > 0 && (
            <div className="h-3 mt-1 rounded-full border-2 border-ink bg-card overflow-hidden" aria-label={`Решено ${solved} из ${total}`}>
              <div className="h-full bg-sun transition-all duration-300" style={{ width: `${(solved / total) * 100}%` }} />
            </div>
          )}
        </div>
        {phase === 'practice' && combo >= 3 && (
          <span key={combo} className="pop-in bg-mint border-2 border-ink rounded-lg px-2 py-1 font-display font-black text-sm rotate-3">
            ×{combo}
          </span>
        )}
      </header>

      {phase === 'theory' && lesson && <Theory lesson={lesson} onStart={() => setPhase('practice')} />}

      {phase === 'practice' && queue && queue.length === 0 && (
        <div className="ink-box rounded-2xl bg-card p-6 text-center flex flex-col gap-3">
          <p className="font-display font-black text-xl">Разминать пока нечего</p>
          <p>Все правила свежие. Загляни завтра.</p>
          <button className="btn btn-paper" onClick={props.onExit}>К тропе</button>
        </div>
      )}
      {phase === 'practice' && current && <ExerciseCard key={`${current.id}-${pos}`} exercise={current} onDone={onDone} />}

      {phase === 'done' && finished && (
        <Result
          finished={finished}
          lesson={lesson}
          onExit={props.onExit}
          onNext={() => {
            const i = LESSONS.findIndex((l) => l.id === lesson?.id)
            const next = LESSONS[i + 1]
            if (next && props.mode === 'lesson') props.onLesson(next.id)
          }}
          hasNext={!!lesson && LESSONS.findIndex((l) => l.id === lesson.id) < LESSONS.length - 1}
        />
      )}
    </div>
  )
}

/** «Собери предложение» — ближе к концу урока: сначала узнаём правило, потом строим фразы. */
function shuffleKeepOrderLast(ex: Exercise[]) {
  const easy = shuffle(ex.filter((e) => e.type !== 'order'))
  const order = shuffle(ex.filter((e) => e.type === 'order'))
  const out = [...easy]
  order.forEach((o, i) => out.splice(Math.min(out.length, 4 + i * 3), 0, o))
  return out
}

function Theory({ lesson, onStart }: { lesson: Lesson; onStart: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <article className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-3 -rotate-[0.5deg]">
        <p className="text-xs uppercase tracking-widest opacity-60">Записка проводника</p>
        <h2 className="font-display font-black text-2xl leading-tight" lang="en">{lesson.title}</h2>
        {lesson.theory.map((t, i) => (
          <p key={i} className="leading-relaxed">{t}</p>
        ))}
      </article>
      <section className="ink-box rounded-2xl bg-card p-5 flex flex-col gap-2 rotate-[0.5deg]">
        <p className="text-xs uppercase tracking-widest opacity-60">Примеры</p>
        {lesson.examples.map((e, i) => (
          <p key={i} className="border-b border-dashed border-ink/30 pb-1.5">
            <b lang="en" className="font-display">{e.en}</b>
            <br />
            <span className="text-sm opacity-75">{e.ru}</span>
          </p>
        ))}
      </section>
      <button className="btn btn-sun text-lg font-display font-black" onClick={onStart} autoFocus>
        К упражнениям →
      </button>
    </div>
  )
}

function Result({ finished, lesson, onExit, onNext, hasNext }: { finished: Finished; lesson?: Lesson; onExit: () => void; onNext: () => void; hasNext: boolean }) {
  const unique = [...new Map(finished.wrong.map((e) => [e.id, e])).values()]
  return (
    <div className="ink-box rounded-2xl bg-card p-6 flex flex-col gap-4 text-center">
      <p className="text-xs uppercase tracking-widest opacity-60">{lesson ? 'Стоянка пройдена' : 'Разминка окончена'}</p>
      <div className="flex justify-center gap-2 text-5xl" aria-label={`${finished.stars} из 3 звёзд`}>
        {[0, 1, 2].map((k) => (
          <span
            key={k}
            className={'pop-in ' + (k < finished.stars ? 'text-sun drop-shadow-[2px_2px_0_#17224F]' : 'opacity-20')}
            style={{ animationDelay: `${k * 120}ms` }}
          >
            ★
          </span>
        ))}
      </div>
      <p className="font-display font-black text-2xl">+{finished.xp} XP</p>
      <p>{finished.mistakes === 0 ? 'Ни одной ошибки — чистая работа!' : `Ошибок: ${finished.mistakes}. Ничего страшного — правило вернётся на разминку.`}</p>
      {unique.length > 0 && (
        <ul className="text-left text-sm flex flex-col gap-1.5">
          {unique.map((e) => (
            <li key={e.id} className="border-b border-dashed border-ink/30 pb-1">
              <b lang="en">{e.q ? e.q.replace('___', e.answers[0]) : e.answers[0]}</b>
              <br />
              <span className="opacity-75">{e.why}</span>
            </li>
          ))}
        </ul>
      )}
      {lesson && finished.stars < 3 && <p className="text-sm opacity-70">Пройди урок ещё раз, чтобы собрать все три звезды.</p>}
      {hasNext && (
        <button className="btn btn-sun text-lg font-display font-black" onClick={onNext}>
          Следующее правило →
        </button>
      )}
      <button className="btn btn-paper" onClick={onExit}>К тропе</button>
    </div>
  )
}
