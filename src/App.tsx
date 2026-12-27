import { ArrowRight, Check, Flag, Globe2, RotateCcw, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { CountryGuess } from './components/CountryGuess'
import { FlagBoard } from './components/FlagBoard'
import { SoundSettings } from './components/SoundSettings'
import { Tutorial } from './components/Tutorial'
import { countries } from './countries'
import type { Country } from './countries'
import { flagUrl } from './flagUrl'
import { gameReducer, shuffleCountries, startGame, UNDOS_PER_REFILL } from './game'
import type { Point } from './game'
import { createGameAudio, defaultAudioSettings } from './gameAudio'
import type { AudioSettings } from './gameAudio'
import { getPlaygama, requestRewardedUndos, supportsRewardedUndos } from './playgama'
import { markTutorialSeen, shouldShowTutorial } from './tutorialProgress'
import './index.css'
import './App.css'

const stickerTilts = [0, -8, 7, 12, -15]

function platformAudioSettings(settings: AudioSettings) {
  return getPlaygama()?.platform.isAudioEnabled === false
    ? { ...settings, musicMuted: true, effectsMuted: true }
    : settings
}

function App() {
  const [game, dispatch] = useReducer(gameReducer, undefined, startGame)
  const site = useRef<HTMLDivElement>(null)
  const confirmation = useRef<HTMLDialogElement>(null)
  const resultAction = useRef<HTMLButtonElement>(null)
  const audio = useRef<ReturnType<typeof createGameAudio> | null>(null)
  const paused = useRef(false)
  const requestingAd = useRef(false)
  const winning = useRef(false)
  const [winPhase, setWinPhase] = useState<'idle' | 'suspense' | 'celebrating' | 'leaving' | 'arriving'>('idle')
  const soundPreference = useRef(defaultAudioSettings)
  const [rewardStatus, setRewardStatus] = useState<'idle' | 'pending' | 'failed'>('idle')
  const [soundSettings, setSoundSettings] = useState(defaultAudioSettings)
  const [tutorialOpen, setTutorialOpen] = useState(shouldShowTutorial)
  const [stickerOffset] = useState(() => Math.floor(Math.random() * stickerTilts.length))
  const { round, roundNumber } = game
  const score = round.score.toLocaleString('en-US')
  const won = round.status === 'won'
  const suspense = won && winPhase === 'suspense'
  const completed = round.status !== 'playing' && !suspense
  const countryCode = round.country.code
  const nextCode = game.deck[0]?.code

  useEffect(() => {
    const shell = site.current
    if (!shell) return

    const player = createGameAudio()
    audio.current = player
    const bridge = getPlaygama()
    let frozen: Animation[] = []

    function pauseGame() {
      if (!shell || paused.current) return
      paused.current = true
      player.pause()
      frozen = shell.getAnimations?.({ subtree: true }).filter((animation) => {
        const target = (animation.effect as KeyframeEffect | null)?.target
        // The win sequence uses CSS pause state for its phase clock.
        return animation.playState === 'running' && !target?.matches('.play-area[data-win]')
      }) ?? []
      for (const animation of frozen) animation.pause()
      shell.dataset.paused = ''
    }

    function resumeOnInteraction(event: Event) {
      if (!shell || !event.isTrusted || document.hidden || requestingAd.current || bridge?.platform.isPaused ||
        (event instanceof KeyboardEvent && event.repeat)) return
      if (paused.current) {
        paused.current = false
        delete shell.dataset.paused
        for (const animation of frozen) {
          if (animation.playState === 'paused') animation.play()
        }
        frozen = []
      }
      player.activate()
    }

    function onVisibilityChange() {
      if (document.hidden) pauseGame()
    }

    function onPlatformPause(isPaused: boolean) {
      if (isPaused) pauseGame()
    }

    function syncPlatformAudio() {
      player.setSettings(platformAudioSettings(soundPreference.current))
    }

    const gestures = ['click', 'touchend', 'keydown'] as const
    for (const gesture of gestures) shell.addEventListener(gesture, resumeOnInteraction, true)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('blur', pauseGame)
    window.addEventListener('pagehide', pauseGame)
    if (bridge) {
      bridge.platform.on(bridge.EVENT_NAME.PAUSE_STATE_CHANGED, onPlatformPause)
      bridge.platform.on(bridge.EVENT_NAME.AUDIO_STATE_CHANGED, syncPlatformAudio)
      onPlatformPause(bridge.platform.isPaused)
    }
    syncPlatformAudio()
    onVisibilityChange()
    return () => {
      for (const gesture of gestures) shell.removeEventListener(gesture, resumeOnInteraction, true)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('blur', pauseGame)
      window.removeEventListener('pagehide', pauseGame)
      if (bridge) {
        bridge.platform.off(bridge.EVENT_NAME.PAUSE_STATE_CHANGED, onPlatformPause)
        bridge.platform.off(bridge.EVENT_NAME.AUDIO_STATE_CHANGED, syncPlatformAudio)
      }
      player.dispose()
      audio.current = null
    }
  }, [])

  useEffect(() => {
    const viewport = window.visualViewport
    const shell = site.current
    if (!viewport || !shell) return

    function updateViewport() {
      if (!viewport || !shell) return

      // On mobile the keyboard can resize the visual viewport without resizing 100dvh.
      if (viewport.scale === 1 && viewport.height < window.innerHeight) {
        shell.style.setProperty('--visible-height', `${viewport.height}px`)
        shell.style.setProperty('--visible-top', `${viewport.offsetTop}px`)
      } else {
        shell.style.removeProperty('--visible-height')
        shell.style.removeProperty('--visible-top')
      }
    }

    updateViewport()
    viewport.addEventListener('resize', updateViewport)
    viewport.addEventListener('scroll', updateViewport)
    window.addEventListener('resize', updateViewport)
    return () => {
      viewport.removeEventListener('resize', updateViewport)
      viewport.removeEventListener('scroll', updateViewport)
      window.removeEventListener('resize', updateViewport)
    }
  }, [])

  useEffect(() => {
    if (completed && !paused.current && !document.hidden) resultAction.current?.focus({ preventScroll: true })
  }, [completed])

  const canInteract = useCallback(() => !paused.current && !document.hidden && !requestingAd.current && !getPlaygama()?.platform.isPaused, [])

  const playClick = useCallback(() => {
    if (!canInteract()) return false
    void audio.current?.play('click')
    return true
  }, [canInteract])

  const advanceRound = useCallback(() => {
    winning.current = false
    dispatch({ type: 'next', freshDeck: nextCode ? undefined : shuffleCountries(countryCode) })
  }, [countryCode, nextCode])

  const nextRound = useCallback(() => {
    if (suspense || (won && winPhase === 'leaving') || !playClick()) return
    if (won) setWinPhase('leaving')
    else advanceRound()
  }, [advanceRound, playClick, suspense, winPhase, won])

  function changeSoundSettings(next: AudioSettings) {
    soundPreference.current = next
    setSoundSettings(next)
    audio.current?.setSettings(platformAudioSettings(next))
  }

  async function undoPeek() {
    if (!canInteract()) return
    if (game.undosRemaining > 0) {
      if (round.peeks.length && playClick()) dispatch({ type: 'undo' })
      return
    }

    if (!supportsRewardedUndos()) return
    requestingAd.current = true
    setRewardStatus('pending')
    const rewarded = await requestRewardedUndos().catch(() => false)
    requestingAd.current = false
    if (rewarded) dispatch({ type: 'rewarded-undos' })
    setRewardStatus(rewarded ? 'idle' : 'failed')
  }

  const canRequestAd = game.undosRemaining === 0 && supportsRewardedUndos()
  const undoLabel = rewardStatus === 'pending' ? 'Ad loading (0)'
    : canRequestAd ? (rewardStatus === 'failed' ? 'Retry ad (0)' : 'Watch ad (0 undos)')
      : `Undo Peek (${game.undosRemaining})`

  function dismissTutorial() {
    markTutorialSeen()
    setTutorialOpen(false)
  }

  const peek = useCallback((point: Point) => {
    if (winning.current || !canInteract()) return
    void audio.current?.play('peek')
    dispatch({ type: 'peek', point })
  }, [canInteract])

  const guess = useCallback((country: Country) => {
    if (winning.current || !canInteract()) return
    const correct = country.code === countryCode
    if (correct) {
      winning.current = true
      setWinPhase('suspense')
    }
    const effect = correct ? 'suspense' : 'wrong'
    void audio.current?.play(effect)
    dispatch({ type: 'guess', country })
  }, [canInteract, countryCode])

  function giveUp() {
    if (!canInteract()) return
    void audio.current?.play('failed')
    confirmation.current?.close()
    dispatch({ type: 'give-up' })
  }

  return (
    <div className="site" ref={site}>
      <header className="site-header">
        <div className="header-inner">
          <h1 className="brand"><span className="brand-icon"><Flag size={20} aria-hidden="true" /></span>FLAGOO<span className="brand-dot" aria-hidden="true">.</span></h1>
          <div className="header-actions">
            <div className="catalog"><Globe2 size={16} aria-hidden="true" /> {countries.length} flags to discover</div>
            <SoundSettings settings={soundSettings} onChange={changeSoundSettings} onReplayTutorial={() => setTutorialOpen(true)} />
          </div>
        </div>
      </header>

      <main className="game" aria-label="Flag guessing game">
        <section className="stats" aria-label="Round statistics">
          <div className="stat score-stat">
            <div className="stat-label">Score</div>
            <strong aria-live="polite">{score}</strong>
          </div>
          <div className="stat">
            <div className="stat-label">Peeks</div>
            <strong>{round.peekCount}</strong>
          </div>
        </section>

        <section className="play-area" aria-label="Current flag" data-win={winPhase === 'idle' ? undefined : winPhase}
          onAnimationEnd={(event) => {
            if (event.target !== event.currentTarget) return
            if (winPhase === 'suspense' && (event.animationName === 'win-suspense' || event.animationName === 'win-suspense-still')) {
              void audio.current?.play('correct')
              setWinPhase('celebrating')
            } else if (winPhase === 'celebrating' && event.animationName === 'win-hold') {
              setWinPhase('leaving')
            } else if (winPhase === 'leaving' && event.animationName === 'win-leave') {
              setWinPhase('arriving')
              advanceRound()
            } else if (winPhase === 'arriving' && event.animationName === 'win-arrive') {
              setWinPhase('idle')
            }
          }}>
          <FlagBoard key={roundNumber} country={round.country} peeks={round.peeks} peekCount={round.peekCount} completed={completed}
            suspense={suspense} celebrate={won && completed} nextCode={nextCode} onPeek={peek} onSkip={nextRound} onRetry={playClick} />
          {completed ? (
            <div className={`result ${won ? 'won' : 'gave-up'}`}>
              <div className="result-icon" aria-hidden="true">{won ? <Check size={23} /> : <Flag size={22} />}</div>
              <div className="result-text" role="status">
                <div className="result-label">{won ? 'Flag Found!' : 'Round ended'}</div>
                <h2>{round.country.name}</h2>
                <p>Final score <strong className="result-score">{score}</strong></p>
              </div>
              <button className="primary-button result-button" ref={resultAction} onClick={nextRound} disabled={won && winPhase === 'leaving'}>
                {won ? 'Next Flag' : 'Try Again'}
                {won ? <ArrowRight size={17} aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}
              </button>
            </div>
          ) : (
            <div className="controls" inert={suspense}>
              <CountryGuess key={roundNumber} onGuess={guess} />
              <div className="round-actions">
                <button className="secondary-button undo-button" type="button"
                  disabled={rewardStatus === 'pending' || (game.undosRemaining === 0 ? !canRequestAd : !round.peeks.length)}
                  title={canRequestAd ? `Watch a rewarded video for ${UNDOS_PER_REFILL} more undos`
                    : game.undosRemaining === 0 ? 'Rewarded video unavailable' : undefined}
                  onClick={() => { void undoPeek() }}>
                  <Undo2 size={17} aria-hidden="true" /> {undoLabel}
                </button>
                <button className="secondary-button give-up-button" type="button" onClick={() => {
                  if (playClick()) confirmation.current?.showModal()
                }}>
                  <Flag size={16} aria-hidden="true" /> Give Up
                </button>
              </div>
            </div>
          )}
        </section>
        {game.missedFlags.length > 0 && (
          <ol className="missed-stickers" aria-label="Missed flags" role="list">
            {game.missedFlags.map((missed, index) => {
              const guessIndex = round.wrongCount - game.missedFlags.length + index
              return (
                <li className="missed-sticker" key={guessIndex}
                  style={{ '--sticker-tilt': `${stickerTilts[(stickerOffset + roundNumber + guessIndex) % stickerTilts.length]}deg` } as CSSProperties}>
                  <img src={flagUrl(missed.code)} alt="" />
                  <span className="missed-country">{missed.name}</span>
                </li>
              )
            })}
          </ol>
        )}
      </main>

      {tutorialOpen && <Tutorial onDone={dismissTutorial} />}

      <dialog ref={confirmation} className="confirmation" aria-labelledby="give-up-title" aria-describedby="give-up-description">
        <h2 id="give-up-title">Give up?</h2>
        <p id="give-up-description">This ends the round and reveals the flag.</p>
        <div className="confirmation-actions">
          <button className="secondary-button" type="button" autoFocus onClick={() => {
            if (playClick()) confirmation.current?.close()
          }}>Keep playing</button>
          <button className="primary-button" type="button" onClick={giveUp}>Give Up</button>
        </div>
      </dialog>
    </div>
  )
}

export default App
