import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SwipeCard } from './SwipeCard'
import type { CardQuestion } from '../lib/options'

const question: CardQuestion = {
  word: { id: 8, en: 'apple', ru: 'яблоко', example: 'This apple is very sweet.', partOfSpeech: 'noun', islandId: 1, rank: 8 },
  left: 'яблоко',
  right: 'сыр',
  correctSide: 'left',
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('SwipeCard', () => {
  it('стрелка в сторону верного ответа: штамп «ЕСТЬ!» и переход дальше', () => {
    const onAnswer = vi.fn()
    const onNext = vi.fn()
    render(<SwipeCard question={question} onAnswer={onAnswer} onNext={onNext} />)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(onAnswer).toHaveBeenCalledWith(true)
    expect(screen.getByText('ЕСТЬ!')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1000))
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('ошибка: «МИМО», потом «Не угадал» с переводом и примером, дальше по кнопке', () => {
    const onAnswer = vi.fn()
    const onNext = vi.fn()
    render(<SwipeCard question={question} onAnswer={onAnswer} onNext={onNext} />)
    fireEvent.click(screen.getByRole('button', { name: /сыр/ }))
    expect(onAnswer).toHaveBeenCalledWith(false)
    expect(screen.getByText('МИМО')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(500))
    expect(screen.getByText('Не угадал')).toBeInTheDocument()
    expect(screen.getByText(/This apple is very sweet/)).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(5000))
    expect(onNext).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Дальше' }))
    act(() => vi.advanceTimersByTime(500))
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('свайп пальцем дальше порога выбирает сторону', () => {
    const onAnswer = vi.fn()
    render(<SwipeCard question={question} onAnswer={onAnswer} onNext={() => {}} />)
    const card = screen.getByTestId('swipe-card').firstElementChild as HTMLElement
    card.setPointerCapture = () => {}
    fireEvent.pointerDown(card, { pointerId: 1, clientX: 200, clientY: 200 })
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 260, clientY: 205 })
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 340, clientY: 205 })
    fireEvent.pointerUp(card, { pointerId: 1, clientX: 340, clientY: 205 })
    expect(onAnswer).toHaveBeenCalledWith(false)
  })

  it('короткий сдвиг не считается ответом', () => {
    const onAnswer = vi.fn()
    render(<SwipeCard question={question} onAnswer={onAnswer} onNext={() => {}} />)
    const card = screen.getByTestId('swipe-card').firstElementChild as HTMLElement
    card.setPointerCapture = () => {}
    fireEvent.pointerDown(card, { pointerId: 1, clientX: 200, clientY: 200 })
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 240, clientY: 200 })
    fireEvent.pointerUp(card, { pointerId: 1, clientX: 240, clientY: 200 })
    expect(onAnswer).not.toHaveBeenCalled()
  })
})

describe('SwipeCard: «Уже знаю» и исправление перевода', () => {
  it('«Уже знаю» не считается ответом и уводит карточку', () => {
    const onAnswer = vi.fn()
    const onKnown = vi.fn()
    const onNext = vi.fn()
    render(<SwipeCard question={question} isNew onAnswer={onAnswer} onNext={onNext} onKnown={onKnown} />)
    fireEvent.click(screen.getByRole('button', { name: 'Уже знаю' }))
    expect(onKnown).toHaveBeenCalled()
    expect(onAnswer).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(500))
    expect(onNext).toHaveBeenCalled()
  })
  it('после ошибки можно исправить перевод', () => {
    const onFix = vi.fn()
    render(<SwipeCard question={question} onAnswer={() => {}} onNext={() => {}} onFixTranslation={onFix} />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    act(() => vi.advanceTimersByTime(500))
    fireEvent.click(screen.getByRole('button', { name: 'Исправить перевод' }))
    fireEvent.change(screen.getByLabelText('Новый перевод'), { target: { value: 'яблочко' } })
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(onFix).toHaveBeenCalledWith('яблочко')
    expect(screen.getByText(/яблочко/)).toBeInTheDocument()
  })
})

describe('SwipeCard: время на ответ', () => {
  it('без ответа за отведённое время — ошибка', () => {
    const onAnswer = vi.fn()
    render(<SwipeCard question={question} onAnswer={onAnswer} onNext={() => {}} timeLimitMs={10_000} compact />)
    act(() => vi.advanceTimersByTime(9_900))
    expect(onAnswer).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(200))
    expect(onAnswer).toHaveBeenCalledWith(false)
  })
})
