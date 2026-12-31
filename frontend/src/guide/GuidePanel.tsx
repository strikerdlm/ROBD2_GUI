import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Headphones, ListMusic, Minimize2, Search, X } from 'lucide-react'
import type { Page } from '../types'
import { lessons, type GuideLanguage, type Topic } from './catalog'
import { areas, browse, initialTopic, locales } from './navigation'
import { tracks } from './tracks'
import { Player } from './Player'
import { quietGuide } from './quiet'
import './guide.css'

interface Props {
  page?: Page
  start?: string
  close: () => void
}

export default function GuidePanel({ page, start, close }: Props) {
  const { t, i18n } = useTranslation()
  const [current] = useState(() => initialTopic(page, start))
  const [selected, setSelected] = useState(current)
  const [override, setOverride] = useState<GuideLanguage>()
  const language = override ?? (i18n.language === 'es' ? 'es' : 'en')
  const [query, setQuery] = useState('')
  const [listOpen, setListOpen] = useState(false)
  const [mini, setMini] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const groups = useMemo(() => browse(current, language, query, t), [current, language, query, t])
  const order = groups.flatMap(group => group.ids)
  const index = order.indexOf(selected)
  const tabStop = index < 0 ? order[0] : selected

  // Close while the dialog is still connected so the browser can restore focus.
  useLayoutEffect(() => {
    const el = dialog.current!
    const expand = () => setMini(false)
    window.addEventListener('guide-expand', expand)
    if (!mini) {
      el.showModal()
      el.querySelector<HTMLButtonElement>('.guide-play')?.focus({ preventScroll: true })
    }
    return () => {
      window.removeEventListener('guide-expand', expand)
      el.close()
    }
  }, [mini])

  useEffect(() => {
    if (mini) return
    if (listOpen) search.current?.focus()
    const list = results.current!
    const active = list.querySelector<HTMLElement>('[aria-current]')
    if (active && !query) list.scrollTop = Math.max(0, active.offsetTop - list.clientHeight / 2)
    else list.scrollTop = 0
  }, [listOpen, selected, mini, query, language])

  function choose(id: Topic) {
    setSelected(id)
    setListOpen(false)
    // Wait for the selected recording to replace the old player.
    requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>('.guide-play')?.focus())
  }

  function focusResult(index: number) {
    const buttons = results.current?.querySelectorAll('button')
    buttons?.[index]?.focus()
  }

  const title = t('Audio guide')
  return createPortal(
    <dialog ref={dialog} className={'guide-panel' + (listOpen ? ' browse' : '')} aria-label={title}
      onCancel={e => { e.preventDefault(); e.stopPropagation(); close() }}
      onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) close() }}>
      <header className="guide-header row between">
        <h2 className="row"><Headphones />{title}</h2>
        <div className="row guide-actions">
          <select aria-label={t('Narration language')} value={language} onChange={e => {
            setOverride(e.target.value as GuideLanguage)
            setQuery('')
          }}>
            <option value="en">{t('English (US)')}</option>
            <option value="es">{t('Spanish (Colombia)')}</option>
          </select>
          {page && <button className="icon" aria-label={t('Minimize guide')} title={t('Minimize guide')}
            onClick={() => { setListOpen(false); setMini(true) }}><Minimize2 /></button>}
          <button className="icon" aria-label={t('Close guide')} title={t('Close guide')} onClick={close}><X /></button>
        </div>
      </header>
      <button className="guide-browse" aria-expanded={listOpen} onClick={() => {
        if (listOpen) choose(selected)
        else { quietGuide(); setListOpen(true) }
      }}>
        <ListMusic />{t(listOpen ? 'Back to lesson' : 'Browse lessons')}<ChevronRight />
      </button>
      <div className="guide-grid">
        <section className="guide-library" aria-label={t('All lessons')}>
          <div className="guide-search row">
            <Search /><input type="search" aria-label={t('Search all lessons')} ref={search}
              placeholder={t('Search lessons')} value={query} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing || !order.length) return
                if (e.key === 'ArrowDown') { e.preventDefault(); focusResult(0) }
                if (e.key === 'Enter') { e.preventDefault(); choose(order[0]) }
              }} />
            {query && <button type="button" className="icon" aria-label={t('Clear search')}
              onClick={() => { setQuery(''); search.current?.focus() }}><X size={16} /></button>}
          </div>
          <div ref={results} className="guide-results">
            {!order.length && <p role="status">{t('No matching lessons. Try another word.')}</p>}
            {groups.map(({ area, ids }) => <section key={area}>
              <h3>{t(areas[area])}<span>{ids.length}</span></h3>
              {ids.map(id => <button key={id} lang={locales[language]}
                aria-current={selected === id ? 'true' : undefined} onClick={() => choose(id)}
                tabIndex={id === tabStop ? 0 : -1} aria-keyshortcuts="ArrowUp ArrowDown Home End"
                onKeyDown={e => {
                  const i = order.indexOf(id)
                  if (e.key === 'ArrowUp') {
                    if (i) focusResult(i - 1)
                    else search.current?.focus()
                  } else if (e.key === 'ArrowDown') focusResult(i + 1)
                  else if (e.key === 'Home') focusResult(0)
                  else if (e.key === 'End') focusResult(order.length - 1)
                  else return
                  e.preventDefault()
                }}>
                <span>{lessons[id][language][0]}
                  {!tracks[language][id] && <small lang={i18n.language}>{t('English audio')}</small>}
                </span>{selected === id && <ChevronRight size={16} />}
              </button>)}
            </section>)}
          </div>
        </section>
        <Player key={selected + language} topic={selected} language={language}
          mini={mini} expand={() => setMini(false)} close={close}
          previous={index > 0 ? () => choose(order[index - 1]) : undefined}
          next={index >= 0 && index + 1 < order.length ? () => choose(order[index + 1]) : undefined}
          returnHere={selected !== current ? () => { setQuery(''); choose(current) } : undefined} />
      </div>
    </dialog>, document.body)
}
