import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ensureSeeded } from '../db'
import { prepareIslandForBoss } from '../lib/devtools'
import { Battle } from './Battle'

describe('экран боя', () => {
  it('если не ответить за 10 секунд — минус жизнь', async () => {
    await ensureSeeded()
    await prepareIslandForBoss()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<Battle islandId={1} onExit={() => {}} onTrain={() => {}} />)
    await screen.findByTestId('swipe-card')
    await act(async () => {}) // дождаться эффектов, в которых ставится таймер
    expect(screen.getByLabelText('Жизни: 3 из 3')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(10_050))
    expect(screen.getByLabelText('Жизни: 2 из 3')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(600))
    fireEvent.click(screen.getByRole('button', { name: 'Дальше' }))
    act(() => vi.advanceTimersByTime(400))
    // второй ход — ввод слова
    expect(screen.getByTestId('type-card')).toBeInTheDocument()
    vi.useRealTimers()
  })
})
