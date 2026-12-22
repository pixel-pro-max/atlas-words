import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TypeCard } from './TypeCard'

const word = { id: 8, en: 'apple', ru: 'яблоко', example: 'This apple is very sweet.', partOfSpeech: 'noun' as const, islandId: 1, rank: 8 }

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const type = (v: string) => fireEvent.change(screen.getByLabelText('Английское слово'), { target: { value: v } })

describe('TypeCard', () => {
  it('показывает русский перевод и принимает верный ввод', () => {
    const onAnswer = vi.fn()
    const onNext = vi.fn()
    render(<TypeCard word={word} onAnswer={onAnswer} onNext={onNext} />)
    expect(screen.getByRole('heading', { name: 'яблоко' })).toBeInTheDocument()
    type('Apple')
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(onAnswer).toHaveBeenCalledWith(true)
    expect(screen.getByText('ЕСТЬ!')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1000))
    expect(onNext).toHaveBeenCalled()
  })
  it('опечатка засчитывается, но показывается правильное написание', () => {
    const onAnswer = vi.fn()
    render(<TypeCard word={word} onAnswer={onAnswer} onNext={() => {}} />)
    type('aple')
    fireEvent.submit(screen.getByLabelText('Английское слово').closest('form')!)
    expect(onAnswer).toHaveBeenCalledWith(true)
    expect(screen.getByRole('note')).toHaveTextContent('apple')
  })
  it('неверный ввод: «Не угадал» и что было написано', () => {
    const onAnswer = vi.fn()
    render(<TypeCard word={word} onAnswer={onAnswer} onNext={() => {}} />)
    type('orange')
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(onAnswer).toHaveBeenCalledWith(false)
    act(() => vi.advanceTimersByTime(500))
    expect(screen.getByText('Не угадал')).toBeInTheDocument()
    expect(screen.getByText('orange')).toBeInTheDocument()
  })
  it('«Не помню» — это ошибка', () => {
    const onAnswer = vi.fn()
    render(<TypeCard word={word} onAnswer={onAnswer} onNext={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Не помню' }))
    expect(onAnswer).toHaveBeenCalledWith(false)
  })
})
