import { Check, Hand, Search } from 'lucide-react'
import { useId, useLayoutEffect, useRef } from 'react'
import { flagUrl } from '../flagUrl'
import './Tutorial.css'

export function Tutorial({ onDone }: { onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  function dismiss() {
    dialog.current?.close()
    onDone()
  }

  return (
    <dialog className="tutorial" ref={dialog} aria-labelledby={heading} onCancel={(event) => {
      event.preventDefault()
      dismiss()
    }}>
      <h2 id={heading}>How to play</h2>
      <ol className="tutorial-steps" role="list">
        <li>
          <div className="tutorial-visual" aria-hidden="true">
            <div className="tutorial-flag tutorial-click">
              <span className="tutorial-tap-ring" />
              <Hand className="tutorial-hand" size={24} />
            </div>
          </div>
          <strong><span>1</span> Click</strong>
          <span className="visually-hidden">Click or tap the covered flag.</span>
        </li>
        <li>
          <div className="tutorial-visual" aria-hidden="true">
            <div className="tutorial-flag tutorial-peek">
              <img src={flagUrl('JP')} alt="" />
            </div>
          </div>
          <strong><span>2</span> Peek</strong>
          <span className="visually-hidden">Each peek reveals a circular part of the flag.</span>
        </li>
        <li>
          <div className="tutorial-visual" aria-hidden="true">
            <div className="tutorial-guess">
              <div><Search size={12} /> Jap<span className="tutorial-caret" /></div>
              <div className="tutorial-option">Japan <Check size={12} /></div>
            </div>
          </div>
          <strong><span>3</span> Guess</strong>
          <span className="visually-hidden">Type a country name and select it from the suggestions.</span>
        </li>
      </ol>
      <div className="tutorial-actions">
        <button className="secondary-button" type="button" onClick={dismiss}>Skip</button>
        <button className="primary-button" type="button" onClick={dismiss}>Play</button>
      </div>
    </dialog>
  )
}
