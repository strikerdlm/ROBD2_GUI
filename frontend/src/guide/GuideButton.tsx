import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Headphones } from 'lucide-react'
import type { Page } from '../types'
import type { Topic } from './catalog'
import { dismissEvent } from './quiet'
import './button.css'

const GuidePanel = lazy(() => import('./GuidePanel'))

// A missing guide module must never unmount the recorder or a form in progress.
class GuideBoundary extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

type Target = { page: Page; topic?: never } | { topic: Topic; page?: never }

export function GuideButton({ page, topic }: Target) {
  const { t } = useTranslation()
  const button = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(() => !!page && new URLSearchParams(location.search).get('guide') === 'launcher')
  const [start, setStart] = useState<string | undefined>(visible ? 'launcher' : topic)
  useEffect(() => {
    if (!visible) return
    const dismiss = () => setVisible(false)
    window.addEventListener(dismissEvent, dismiss)
    return () => window.removeEventListener(dismissEvent, dismiss)
  }, [visible])
  useEffect(() => {
    if (!page) return
    const url = new URL(location.href)
    if (url.searchParams.get('guide') === 'launcher') {
      url.searchParams.delete('guide')
      history.replaceState(history.state, '', url)
    }
    function shortcut(event: KeyboardEvent) {
      if (event.key !== '?' || event.altKey || event.metaKey || event.ctrlKey || event.repeat || event.isComposing ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) return
      if (document.querySelector('.guide-panel[open]')) return
      const dialog = document.querySelector('dialog[open]')
      const trigger = dialog ? dialog.querySelector<HTMLButtonElement>('button.guide-trigger') : button.current
      if (!trigger) return
      event.preventDefault()
      trigger.focus({ preventScroll: true })
      trigger.click()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [page])

  function close() {
    setVisible(false)
    const trigger = button.current
    requestAnimationFrame(() => trigger?.focus({ preventScroll: true }))
  }

  function open() {
    if (!visible) {
      const section = button.current?.closest('dialog') ?? document.getElementById('content')
      const selector = page ? '[data-guide-topic]:not(details)' : 'details[open][data-guide-topic]'
      setStart(section?.querySelector<HTMLElement>(selector)?.dataset.guideTopic ?? topic)
      setVisible(true)
    } else {
      window.dispatchEvent(new Event('guide-expand'))
    }
  }

  return <>
    <button ref={button} type="button" className={'guide-trigger ' + (page ? 'plain' : 'icon')}
      aria-label={t('Audio guide')} title={t('Audio guide') + ' (?)'} aria-haspopup="dialog"
      aria-keyshortcuts="?" onClick={open}>
      <Headphones />{page && <span>{t('Audio guide')}</span>}
    </button>
    {visible && <GuideBoundary fallback={
      <div role="alert" className="notice warn guide-message">
        {t('The audio guide could not load. You can keep working.')}
        <button type="button" onClick={close}>{t('Dismiss')}</button>
      </div>
    }>
      <Suspense fallback={<span role="status" className="notice guide-message">{t('Loading…')}</span>}>
        <GuidePanel page={page} start={start} close={close} />
      </Suspense>
    </GuideBoundary>}
  </>
}
