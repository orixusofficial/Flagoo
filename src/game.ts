import { countries } from './countries'
import type { Country } from './countries'

export const START_SCORE = 1000
const MAX_MISSED_FLAGS = 5
export const UNDOS_PER_REFILL = 5

export type Point = { x: number; y: number }
export type Peek = Point & { id: number; radius: number; scoreBefore: number; wrongCountBefore: number }

type Round = {
  country: Country
  score: number
  peeks: Peek[]
  peekCount: number
  wrongCount: number
  status: 'playing' | 'won' | 'gave-up'
}

type Game = {
  round: Round
  deck: Country[]
  roundNumber: number
  missedFlags: Country[]
  undosRemaining: number
}

type Action =
  | { type: 'peek'; point: Point }
  | { type: 'undo' }
  | { type: 'rewarded-undos' }
  | { type: 'give-up' }
  | { type: 'guess'; country: Country }
  | { type: 'next'; freshDeck?: Country[] }

export function shuffleCountries(previousCode?: string) {
  const deck = [...countries]
  for (let index = deck.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    const country = deck[index]
    deck[index] = deck[other]
    deck[other] = country
  }

  if (deck[0].code === previousCode) {
    deck.push(deck.shift()!)
  }

  return deck
}

function newRound(country: Country): Round {
  return { country, score: START_SCORE, peeks: [], peekCount: 0, wrongCount: 0, status: 'playing' }
}

export function startGame(): Game {
  const [country, ...deck] = shuffleCountries()
  return { round: newRound(country), deck, roundNumber: 1, missedFlags: [], undosRemaining: UNDOS_PER_REFILL }
}

export function peekRadius(peekNumber: number) {
  return 9 + (peekNumber - 1) * 5
}

function scoreAfterWrongGuess(score: number) {
  return Math.round(score * 0.80)
}

export function gameReducer(game: Game, action: Action): Game {
  const { round } = game

  if (action.type === 'next') {
    const [country, ...deck] = game.deck.length ? game.deck : action.freshDeck ?? []
    return country ? { ...game, round: newRound(country), deck, roundNumber: game.roundNumber + 1, missedFlags: [] } : game
  }

  if (action.type === 'rewarded-undos') {
    return game.undosRemaining === 0 ? { ...game, undosRemaining: UNDOS_PER_REFILL } : game
  }

  if (round.status !== 'playing') return game

  switch (action.type) {
    case 'peek': {
      const peekCount = round.peekCount + 1
      const score = peekCount === 1 ? round.score : Math.round(round.score * 0.90)
      const radius = peekRadius(peekCount)
      const peek = { ...action.point, id: peekCount, radius, scoreBefore: round.score, wrongCountBefore: round.wrongCount }
      return { ...game, round: { ...round, score, peekCount, peeks: [...round.peeks, peek] } }
    }
    case 'undo': {
      const latest = round.peeks.at(-1)
      if (!latest || game.undosRemaining === 0) return game

      // Replay only wrong guesses made after this peek, with their original per-guess rounding.
      let score = latest.scoreBefore
      for (let count = latest.wrongCountBefore; count < round.wrongCount; count++) {
        score = scoreAfterWrongGuess(score)
      }
      return {
        ...game,
        undosRemaining: game.undosRemaining - 1,
        round: { ...round, score, peekCount: round.peekCount - 1, peeks: round.peeks.slice(0, -1) },
      }
    }
    case 'give-up':
      return { ...game, round: { ...round, status: 'gave-up' } }
    case 'guess': {
      if (action.country.code === round.country.code) {
        return { ...game, round: { ...round, status: 'won' } }
      }

      const wrongCount = round.wrongCount + 1
      const score = scoreAfterWrongGuess(round.score)
      const missedFlags = [...game.missedFlags, action.country].slice(-MAX_MISSED_FLAGS)
      return { ...game, missedFlags, round: { ...round, score, wrongCount } }
    }
  }
}
