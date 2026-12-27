import { RotateCw, SkipForward } from 'lucide-react'
import { memo, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent, PointerEvent } from 'react'
import type { Country } from '../countries'
import { flagUrl } from '../flagUrl'
import { peekRadius } from '../game'
import type { Peek, Point } from '../game'
import { notifyPlaygamaReady } from '../playgama'

declare const __FLAG_ASPECT_RATIOS__: Record<string, number | undefined>

type Props = {
  country: Country
  peeks: Peek[]
  peekCount: number
  completed: boolean
  suspense: boolean
  celebrate: boolean
  nextCode?: string
  onPeek: (point: Point) => void
  onSkip: () => void
  onRetry: () => boolean
}

export const FlagBoard = memo(function FlagBoard({ country, peeks, peekCount, completed, suspense, celebrate, nextCode, onPeek, onSkip, onRetry }: Props) {
  const mask = useId()
  const board = useRef<HTMLDivElement>(null)
  const pointer = useRef<HTMLSpanElement>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [retry, setRetry] = useState(0)
  const [growingId, setGrowingId] = useState<number | null>(null)
  const lastPeek = peeks.at(-1)
  const growing = !completed && lastPeek && lastPeek.id === growingId ? lastPeek : undefined
  const coversBoard = lastPeek && lastPeek.radius >= Math.hypot(
    Math.max(lastPeek.x, 1 - lastPeek.x) * size.width,
    Math.max(lastPeek.y, 1 - lastPeek.y) * size.height,
  )
  const canPeek = loadState === 'ready' && !completed && !suspense && !coversBoard
  const ratio = __FLAG_ASPECT_RATIOS__[country.code] ?? 1.5
  const source = flagUrl(country.code)
  const imageUrl = retry ? `${source}?retry=${retry}` : source
  const previewDiameter = peekRadius(peekCount + 1) * 2

  useLayoutEffect(() => {
    const frame = board.current
    if (!frame) return

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize((previous) => previous.width === width && previous.height === height ? previous : { width, height })
    })
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (loadState !== 'loading') notifyPlaygamaReady()
  }, [loadState])

  useEffect(() => {
    if (loadState !== 'ready' || !nextCode || document.hidden) return

    const next = new Image()
    next.fetchPriority = 'low'
    next.decoding = 'async'
    next.src = flagUrl(nextCode)
    void next.decode().catch(() => undefined)
  }, [loadState, nextCode])

  function handlePeek(event: MouseEvent<HTMLButtonElement>) {
    setGrowingId(peekCount + 1)
    if (event.detail === 0) {
      onPeek({ x: 0.5, y: 0.5 })
      return
    }

    const bounds = event.currentTarget.getBoundingClientRect()
    onPeek({
      x: (event.clientX - bounds.left) / bounds.width,
      y: (event.clientY - bounds.top) / bounds.height,
    })
  }

  function movePointer(event: PointerEvent<HTMLButtonElement>) {
    const ring = pointer.current
    if (!ring || !event.isPrimary) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - bounds.left
    const y = event.clientY - bounds.top
    if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) {
      hidePointer(event)
      return
    }
    ring.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
    if (!ring.hasAttribute('data-tracking')) ring.setAttribute('data-tracking', '')
  }

  function hidePointer(event: PointerEvent<HTMLButtonElement>) {
    const ring = pointer.current
    if (!ring || !event.isPrimary) return
    ring.removeAttribute('data-tracking')
    ring.style.removeProperty('transform')
  }

  const showFlag = completed && loadState === 'ready'
  const tileLeft = growing ? growing.x * size.width - growing.radius : 0
  const tileTop = growing ? growing.y * size.height - growing.radius : 0

  return (
    <div className="board-slot" style={{ '--flag-ratio': ratio } as CSSProperties}>
      <div className="board" ref={board} data-uncovered={showFlag} data-suspense={suspense} data-victory={showFlag && celebrate}>
        {!showFlag && (
          <div className="board-cover" aria-hidden="true">
            {Array.from({ length: 11 }, (_, index) => <span key={index} className="cover-mark">?</span>)}
          </div>
        )}
        {/* An unavailable mask keeps the hidden flag transparent. */}
        <svg className="peek-mask" width="0" height="0" aria-hidden="true">
          <defs>
            <mask id={mask} x="0" y="0" width="100%" height="100%" maskContentUnits="userSpaceOnUse" fill="white">
              {peeks.map(({ id, x, y, radius }) => (
                <circle key={id} className="peek-circle" cx={x * size.width} cy={y * size.height}
                  r={radius} style={{ r: `${radius}px`, display: id === growing?.id ? 'none' : undefined }} />
              ))}
            </mask>
          </defs>
        </svg>
        <img className="flag-art" key={imageUrl} src={imageUrl} decoding="async"
          alt={showFlag ? `Flag of ${country.name}` : ''}
          style={{ maskImage: showFlag ? undefined : `url(#${mask})`, visibility: loadState === 'ready' ? undefined : 'hidden' }}
          onLoad={() => setLoadState('ready')}
          onError={() => setLoadState('error')} />
        {growing && (
          <div key={growing.id} className="peek-tile" aria-hidden="true"
            style={{ left: tileLeft, top: tileTop, width: growing.radius * 2, height: growing.radius * 2 }}
            onAnimationEnd={() => setGrowingId((id) => id === growing.id ? null : id)}>
            <img src={imageUrl} alt="" style={{ left: -tileLeft, top: -tileTop, width: size.width, height: size.height }} />
          </div>
        )}
        {showFlag && celebrate && (
          <div className="victory-sparks" aria-hidden="true">
            {Array.from({ length: 8 }, (_, index) => <i key={index} />)}
          </div>
        )}
        {canPeek && (
          <>
            <span className="peek-pointer" ref={pointer} aria-hidden="true"
              style={{ width: previewDiameter, height: previewDiameter }} />
            <button className="peek-hitbox" type="button" onClick={handlePeek}
              onPointerEnter={movePointer} onPointerMove={movePointer} onPointerDown={movePointer}
              onPointerLeave={hidePointer} onPointerCancel={hidePointer}
              onPointerUp={(event) => { if (event.pointerType === 'touch') hidePointer(event) }}
              aria-label="Peek at the flag. With a keyboard, reveal the center." />
          </>
        )}
        {loadState === 'loading' && <div className="board-message" role="status">Loading flag…</div>}
        {loadState === 'error' && (
          <div className="board-message" role="status">
            <strong>Flag couldn’t load</strong>
            <div className="board-actions" inert={suspense}>
              <button type="button" onClick={() => {
                if (!onRetry()) return
                setLoadState('loading')
                setRetry((count) => count + 1)
              }}><RotateCw size={16} /> Retry</button>
              <button type="button" onClick={onSkip}><SkipForward size={16} /> Skip flag</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
})
