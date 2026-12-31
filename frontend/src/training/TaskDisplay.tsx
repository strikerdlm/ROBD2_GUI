import { useEffect, useEffectEvent, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { TaskRun, Trial } from '../types'
import { balancedTargets } from '../services/training'
import { quietGuide } from '../guide/quiet'

// Use the display window's own clock, animation frames and key events. The
// dashboard can be in the background while the task window has focus.
export function TaskDisplay({ target, phase, finish, progress }: {
  target: Window; phase: TaskRun['phase']; finish: (run?: TaskRun) => void; progress: (n: number) => void
}) {
  const { t, i18n } = useTranslation()
  const [running, begin] = useState(false)
  const [arrow, setArrow] = useState<Trial['target'] | null>(null)
  const done = useEffectEvent(finish)
  const update = useEffectEvent(progress)

  useEffect(() => {
    target.document.title = t('Direction task')
    target.document.documentElement.lang = i18n.language
  }, [target, t, i18n.language])

  useEffect(() => {
    if (!running) return
    const sequence = balancedTargets()
    const trials: Trial[] = []
    const started = Date.now()
    const input = new Set<'keys' | 'pointer'>()
    let timeout = 0, frame = 0, onset: number | null = null, cancelled = false
    function abort() {
      if (cancelled) return
      cancelled = true
      done()
    }
    function prepare() {
      timeout = target.setTimeout(() => {
        frame = target.requestAnimationFrame(() => {
          if (cancelled || target.document.hidden) { abort(); return }
          flushSync(() => setArrow(sequence[trials.length]))
          onset = target.performance.now()
          timeout = target.setTimeout(() => respond(null), 2500)
        })
      }, 350 + Math.random() * 250)
    }
    function respond(response: Trial['response'], source?: 'keys' | 'pointer', stamp = target.performance.now()) {
      if (onset == null || cancelled || stamp < onset) return
      const delay = stamp - onset
      if (delay > 3000 || target.document.hidden) { abort(); return }
      if (delay > 2500) response = null
      onset = null
      target.clearTimeout(timeout)
      if (response && source) input.add(source)
      trials.push({ target: sequence[trials.length], response, ms: response ? Math.round(delay) : null })
      setArrow(null)
      update(trials.length)
      if (trials.length < sequence.length) { prepare(); return }
      const ended = Date.now()
      if (ended <= started || ended - started > 120000) { abort(); return }
      cancelled = true
      done({ version: 'arrows-1', phase, trials, started, ended,
        input: input.size === 2 ? 'mixed' : input.has('keys') ? 'keys' : input.has('pointer') ? 'pointer' : 'none' })
    }
    function key(e: KeyboardEvent) {
      if (e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return
      if (e.key === 'Escape') { abort(); return }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      respond(e.key === 'ArrowLeft' ? 'left' : 'right', 'keys', e.timeStamp)
    }
    function pointer(e: PointerEvent) {
      const side = (e.target as HTMLElement | null)?.closest?.('button')?.dataset.side
      if (e.isPrimary && e.button === 0 && (side === 'left' || side === 'right')) respond(side, 'pointer', e.timeStamp)
    }
    const visibility = () => { if (target.document.hidden) abort() }
    const watchdog = target.setTimeout(abort, 90000)
    target.addEventListener('keydown', key)
    target.addEventListener('pointerdown', pointer)
    target.document.addEventListener('visibilitychange', visibility)
    prepare()
    return () => {
      cancelled = true
      target.clearTimeout(timeout)
      target.clearTimeout(watchdog)
      target.cancelAnimationFrame(frame)
      target.removeEventListener('keydown', key)
      target.removeEventListener('pointerdown', pointer)
      target.document.removeEventListener('visibilitychange', visibility)
    }
  }, [running, phase, target])

  return createPortal(<main className="task-display">
    {!running ? <>
      <h1>{t('Direction task')}</h1>
      <p>{t('Press the matching arrow key or tap the matching side when an arrow appears.')}</p>
      <button className="primary" onClick={() => { quietGuide(); begin(true) }}>{t('Begin task')}</button>
    </> : <>
      <div className="task-symbol" role="status" data-target={arrow}>
        {arrow === 'left' ? <ArrowLeft aria-label={t('Left')} /> :
          arrow === 'right' ? <ArrowRight aria-label={t('Right')} /> : <span>+</span>}
      </div>
      <div className="row"><button data-side="left"><ArrowLeft />{t('Left')}</button>
        <button data-side="right">{t('Right')}<ArrowRight /></button></div>
    </>}
  </main>, target.document.body)
}
