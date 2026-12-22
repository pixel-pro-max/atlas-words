import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db, ensureSeeded } from '../db'
import { Collection } from './Collection'
import { grantIdiom } from '../lib/idioms'

describe('коллекция', () => {
  it('показывает наклейки с уровнями и найденные идиомы', async () => {
    await ensureSeeded()
    await db.progress.bulkPut([
      { wordId: 1, step: 0, dueAt: 0, correct: 0, wrong: 0 },
      { wordId: 2, step: 3, dueAt: 0, correct: 3, wrong: 0 },
      { wordId: 3, step: 7, dueAt: 0, correct: 7, wrong: 0 },
    ])
    const idiom = (await grantIdiom())!
    render(<Collection />)
    expect(await screen.findByText('food')).toBeInTheDocument()
    expect(screen.getByText('яйцо')).toBeInTheDocument()
    expect(screen.getByText('птенец')).toBeInTheDocument()
    expect(screen.getByText('легенда')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Легенды/ }))
    expect(screen.queryByText('food')).not.toBeInTheDocument()
    expect(screen.getByText('bread')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Идиомы/ }))
    expect(screen.getByText(idiom.en)).toBeInTheDocument()
  })
})
