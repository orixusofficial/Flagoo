import { CircleHelp, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react'
import { useId, useRef } from 'react'
import type { AudioSettings } from '../gameAudio'

const channels = [
  { label: 'Music', volume: 'musicVolume', muted: 'musicMuted' },
  { label: 'Sound effects', volume: 'effectsVolume', muted: 'effectsMuted' },
] as const

export function SoundSettings({ settings, onChange, onReplayTutorial }: {
  settings: AudioSettings
  onChange: (settings: AudioSettings) => void
  onReplayTutorial: () => void
}) {
  const id = useId()
  const details = useRef<HTMLDetailsElement>(null)

  return (
    <details className="sound-settings" ref={details}>
      <summary aria-label="Sound settings" title="Sound settings">
        <SlidersHorizontal size={17} aria-hidden="true" />
      </summary>
      <div className="sound-settings-panel">
        {channels.map(({ label, volume, muted }) => {
          const MuteIcon = settings[muted] ? VolumeX : Volume2
          const muteLabel = `${settings[muted] ? 'Unmute' : 'Mute'} ${label.toLowerCase()}`
          return (
            <div className="sound-channel" key={volume}>
              <label htmlFor={`${id}-${volume}`}>{label} volume</label>
              <input id={`${id}-${volume}`} type="range" min="0" max="100" value={Math.round(settings[volume] * 100)}
                aria-valuetext={`${Math.round(settings[volume] * 100)}%`}
                onChange={(event) => onChange({ ...settings, [volume]: event.currentTarget.valueAsNumber / 100 })} />
              <button type="button" aria-label={muteLabel} title={muteLabel} data-muted={settings[muted]}
                onClick={() => onChange({ ...settings, [muted]: !settings[muted] })}>
                <MuteIcon size={17} aria-hidden="true" />
              </button>
            </div>
          )
        })}
        <button className="sound-tutorial-button" type="button" onClick={() => {
          const menu = details.current
          if (menu) {
            menu.open = false
            menu.querySelector('summary')?.focus()
          }
          onReplayTutorial()
        }}>
          <CircleHelp size={16} aria-hidden="true" /> Replay tutorial
        </button>
      </div>
    </details>
  )
}
