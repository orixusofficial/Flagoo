import { expect, test } from '@playwright/test'
import { gameReducer, startGame } from '../src/game'

const peek = { type: 'peek', point: { x: 0.5, y: 0.5 } } as const

test('the first peek is free and each later peek compounds a rounded 10% deduction', () => {
  let game = startGame()
  expect(game.round.score).toBe(1000)

  for (const score of [1000, 900, 810, 729, 656]) {
    game = gameReducer(game, peek)
    expect(game.round.score).toBe(score)
  }
})

test('wrong guesses compound a rounded 20% deduction without ending the round', () => {
  let game = startGame()
  const wrongGuess = { type: 'guess', country: game.deck[0] } as const

  for (const [index, score] of [800, 640, 512, 410, 328].entries()) {
    game = gameReducer(game, wrongGuess)
    expect(game.round.score).toBe(score)
    expect(game.round.wrongCount).toBe(index + 1)
    expect(game.round.status).toBe('playing')
  }

  const sixthGuess = game.deck[1]
  game = gameReducer(game, { type: 'guess', country: sixthGuess })
  expect(game.round.score).toBe(262)
  expect(game.round.wrongCount).toBe(6)
  expect(game.round.status).toBe('playing')
  expect(game.missedFlags).toEqual([...Array(4).fill(wrongGuess.country), sixthGuess])
  expect(gameReducer(game, { type: 'guess', country: game.round.country }).round.status).toBe('won')
  expect(gameReducer(game, { type: 'give-up' }).round.status).toBe('gave-up')
  expect(gameReducer(game, { type: 'next' }).round.score).toBe(1000)
})

test('undo removes only each latest peek from the rounded score history', () => {
  let game = startGame()
  const wrongGuess = { type: 'guess', country: game.deck[0] } as const
  const steps = [[peek, 1000], [peek, 900], [wrongGuess, 720], [peek, 648], [wrongGuess, 518]] as const

  expect(game.round.score).toBe(1000)
  for (const [action, score] of steps) {
    game = gameReducer(game, action)
    expect(game.round.score).toBe(score)
  }

  const missedFlags = game.missedFlags
  for (const [index, score] of [576, 640, 640].entries()) {
    game = gameReducer(game, { type: 'undo' })
    expect(game.round.score).toBe(score)
    expect(game.round.peekCount).toBe(2 - index)
    expect(game.round.peeks).toHaveLength(2 - index)
    expect(game.round.wrongCount).toBe(2)
    expect(game.missedFlags).toEqual(missedFlags)
  }
  expect(gameReducer(game, { type: 'undo' })).toBe(game)
  const freePeek = gameReducer(game, peek)
  expect(freePeek.round.score).toBe(640)
  expect(freePeek.round.peeks[0].radius).toBe(9)
  expect(gameReducer(freePeek, peek).round.score).toBe(576)
})
