import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { ExerciseCard } from './ExerciseCard'
import { LESSONS } from '../lib/grammar'

const all = LESSONS.flatMap((l) => l.exercises)

describe('ExerciseCard', () => {
  it('выбор: верный ответ ставит штамп и сам идёт дальше', async () => {
    vi.useFakeTimers()
    const ex = all.find((e) => e.type === 'choice')!
    const onDone = vi.fn()
    render(<ExerciseCard exercise={ex} onDone={onDone} />)
    fireEvent.click(screen.getByRole('button', { name: ex.answers[0] }))
    expect(screen.getByText('ЕСТЬ!')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(800))
    expect(onDone).toHaveBeenCalledWith(true)
    vi.useRealTimers()
  })

  it('ввод: ошибка показывает правильный ответ и объяснение', () => {
    const ex = all.find((e) => e.type === 'type')!
    const onDone = vi.fn()
    render(<ExerciseCard exercise={ex} onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('Ответ'), { target: { value: 'zzz' } })
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.getByRole('alert')).toHaveTextContent('МИМО')
    expect(screen.getByRole('alert')).toHaveTextContent(ex.answers[0])
    expect(screen.getByRole('alert')).toHaveTextContent(ex.why)
    fireEvent.click(screen.getByRole('button', { name: 'Понятно, дальше' }))
    expect(onDone).toHaveBeenCalledWith(false)
  })

  it('собери предложение: плитки по порядку дают верный ответ', () => {
    const ex = all.find((e) => e.type === 'order')!
    render(<ExerciseCard exercise={ex} onDone={() => {}} />)
    const bank = screen.getByLabelText('Слова')
    for (const t of ex.tiles!) {
      const btn = [...bank.querySelectorAll('button')].find((b) => b.textContent === t && !b.disabled)!
      fireEvent.click(btn)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByText('ЕСТЬ!')).toBeInTheDocument()
  })
})
