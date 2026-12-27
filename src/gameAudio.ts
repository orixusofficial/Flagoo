const effectNames = ['click', 'wrong', 'peek', 'suspense', 'correct', 'failed'] as const
type Effect = (typeof effectNames)[number]
const effectsBoost = 1.85

export type AudioSettings = {
  musicVolume: number
  musicMuted: boolean
  effectsVolume: number
  effectsMuted: boolean
}

export const defaultAudioSettings: AudioSettings = {
  musicVolume: 0.14,
  musicMuted: false,
  effectsVolume: 0.55,
  effectsMuted: false,
}

const audioRoot = `${import.meta.env.BASE_URL}audio/`
const effectFiles = new Map<Effect, Promise<ArrayBuffer | undefined>>()

function preloadEffects() {
  for (const effect of effectNames) {
    if (effectFiles.has(effect)) continue
    effectFiles.set(effect, fetch(`${audioRoot}${effect}.wav`)
      .then((response) => response.ok ? response.arrayBuffer() : undefined)
      .catch(() => undefined))
  }
}

export function createGameAudio() {
  preloadEffects()
  const music = new Audio()
  music.preload = 'none'
  music.loop = true
  music.src = `${audioRoot}music.mp3`
  const buffers = new Map<Effect, Promise<AudioBuffer | undefined>>()
  const playing = new Set<AudioBufferSourceNode>()
  let context: AudioContext | undefined
  let musicGain: GainNode | undefined
  let effectsGain: GainNode | undefined
  let settings = defaultAudioSettings
  let paused = true
  let resuming: Promise<void> | undefined
  let startingMusic: Promise<void> | undefined
  let disposed = false
  let latestRequest = 0
  let active: { source: AudioBufferSourceNode; gain: GainNode } | undefined

  function setSettings(next: AudioSettings) {
    settings = next
    if (musicGain) {
      musicGain.gain.value = next.musicMuted ? 0 : next.musicVolume
    } else {
      music.volume = next.musicVolume
    }
    music.muted = next.musicMuted
    if (effectsGain) effectsGain.gain.value = next.effectsMuted ? 0 : next.effectsVolume * effectsBoost
  }

  function activate() {
    if (disposed || document.hidden) return
    if (!paused && context?.state === 'running' && !music.paused) return
    paused = false

    if (!context && typeof AudioContext !== 'undefined') {
      context = new AudioContext()
      musicGain = context.createGain()
      effectsGain = context.createGain()
      // Leave normal levels alone and limit peaks only when the mix is close to clipping.
      const limiter = context.createDynamicsCompressor()
      limiter.threshold.value = -2
      limiter.knee.value = 0
      limiter.ratio.value = 20
      limiter.attack.value = 0.002
      limiter.release.value = 0.08
      limiter.connect(context.destination)
      context.createMediaElementSource(music).connect(musicGain).connect(limiter)
      effectsGain.connect(limiter)
      music.volume = 1
      setSettings(settings)
    }
    if (context && context.state !== 'running' && !resuming) {
      resuming = context.resume().catch(() => undefined).finally(() => { resuming = undefined })
    }
    if (music.paused && !startingMusic) {
      const attempt = music.play().catch(() => undefined)
      startingMusic = attempt
      void attempt.finally(() => {
        if (startingMusic === attempt) startingMusic = undefined
      })
    }
  }

  async function play(effect: Effect) {
    const audio = context
    const output = effectsGain
    if (!audio || !output || paused || disposed || settings.effectsMuted) return

    const request = ++latestRequest
    let pending = buffers.get(effect)
    if (!pending) {
      pending = effectFiles.get(effect)!.then((data) => data && !disposed ? audio.decodeAudioData(data.slice(0)) : undefined)
        .catch(() => undefined)
      buffers.set(effect, pending)
    }

    const [buffer] = await Promise.all([pending, resuming])
    if (!buffer || paused || disposed || settings.effectsMuted || request !== latestRequest || audio.state !== 'running') return

    let startAt = audio.currentTime
    if (active) {
      // Fade the previous effect before starting the next one on the same channel.
      active.gain.gain.setTargetAtTime(0, startAt, 0.003)
      startAt += 0.015
      active.source.stop(startAt)
    }

    const source = audio.createBufferSource()
    const gain = audio.createGain()
    source.buffer = buffer
    source.connect(gain).connect(output)
    active = { source, gain }
    playing.add(source)
    source.onended = () => {
      playing.delete(source)
      source.disconnect()
      gain.disconnect()
      if (active?.source === source) active = undefined
    }
    source.start(startAt)
  }

  function pause() {
    paused = true
    latestRequest++
    startingMusic = undefined
    music.pause()
    for (const source of playing) source.stop()
    playing.clear()
    active = undefined
  }

  function dispose() {
    disposed = true
    pause()
    music.removeAttribute('src')
    music.load()
    buffers.clear()
    void context?.close().catch(() => undefined)
  }

  setSettings(settings)
  return { activate, pause, play, setSettings, dispose }
}
