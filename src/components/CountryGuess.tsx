import { Search } from 'lucide-react'
import { memo, useEffect, useId, useMemo, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { findCountry, suggestCountries } from '../countries'
import type { Country } from '../countries'

export const CountryGuess = memo(function CountryGuess({ onGuess }: { onGuess: (country: Country) => void }) {
  const inputId = useId()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [error, setError] = useState('')
  const suggestions = useMemo(() => suggestCountries(query), [query])
  const expanded = open && suggestions.length > 0

  useEffect(() => {
    if (!expanded || active < 0) return
    const option = document.getElementById(`${listId}-${active}`)
    const list = option?.parentElement
    if (!option || !list) return

    const bounds = list.getBoundingClientRect()
    const target = option.getBoundingClientRect()
    if (target.top < bounds.top) list.scrollTop -= bounds.top - target.top
    if (target.bottom > bounds.bottom) list.scrollTop += target.bottom - bounds.bottom
  }, [active, expanded, listId])

  function guess(country: Country) {
    setQuery('')
    setActive(-1)
    setOpen(false)
    setError('')
    onGuess(country)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const country = findCountry(query)
    if (country) {
      guess(country)
      return
    }
    if (query.trim()) setError('Enter a country name or select a suggestion.')
  }

  function handleKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      setActive(-1)
    }

    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && suggestions.length) {
      event.preventDefault()
      const direction = event.key === 'ArrowDown' ? 1 : -1
      const next = active < 0 && direction === -1
        ? suggestions.length - 1
        : (active + direction + suggestions.length) % suggestions.length
      setOpen(true)
      setActive(next)
    }

    if (event.key === 'Enter' && expanded && suggestions[active] && !event.nativeEvent.isComposing) {
      event.preventDefault()
      guess(suggestions[active])
    }
  }

  return (
    <form className="guess-form" onSubmit={submit} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        setOpen(false)
        setActive(-1)
      }
    }}>
      <label className="visually-hidden" htmlFor={inputId}>Your guess</label>
      <div className="guess-controls">
        <div className="search-wrapper">
          <Search className="search-icon" size={20} aria-hidden="true" />
          <input id={inputId} value={query} placeholder="Guess the country..." autoComplete="off"
            spellCheck={false} enterKeyHint="go" role="combobox" aria-autocomplete="list"
            aria-controls={expanded ? listId : undefined} aria-expanded={expanded}
            aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
            aria-invalid={error ? true : undefined} aria-describedby={error ? `${inputId}-error` : undefined}
            onFocus={() => setOpen(true)} onKeyDown={handleKeys} onChange={(event) => {
              setQuery(event.target.value)
              setOpen(true)
              setActive(-1)
              setError('')
            }} />
          {expanded && (
            <ul className="suggestions" role="listbox" id={listId} aria-label="Countries">
              {suggestions.map((country, index) => (
                <li key={country.code} role="option" id={`${listId}-${index}`} aria-selected={active === index}
                  onMouseDown={(event) => event.preventDefault()} onClick={() => guess(country)}>
                  {country.name}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {error && <p className="guess-error" id={`${inputId}-error`} role="status">{error}</p>}
    </form>
  )
})
