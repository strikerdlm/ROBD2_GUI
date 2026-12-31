import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  AudioLines, ChevronLeft, ChevronRight, Headphones, Maximize2, Pause, Play, RotateCcw,
  Square, Volume2, VolumeX, X,
} from 'lucide-react'
import { lessons, type GuideLanguage, type Topic } from './catalog'
import { areas, locales, preference, speeds, timeLabel } from './navigation'
import { quietEvent } from './quiet'
import { tracks } from './tracks'

interface Props {
  topic: Topic
  language: GuideLanguage
  mini: boolean
  expand: () => void
  close: () => void
  previous?: () => void
  next?: () => void
  returnHere?: () => void
}

export function Player({ topic, language, mini, expand, close, previous, next, returnHere }: Props) {
  const { t, i18n } = useTranslation()
  const media = useRef<HTMLAudioElement>(null)
  const channel = useRef<BroadcastChannel | null>(null)
  const [speed, setSpeed] = useState(() => preference('speed'))
  const [volume, setVolume] = useState(() => preference('volume'))
  const [muted, setMuted] = useState(() => localStorage.getItem('guide-muted') === 'yes')
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [title, ...steps] = lessons[topic][language]
  const locale = locales[language]
  const englishOnly = !tracks[language][topic]
  const voice = englishOnly ? 'en' : language
  const [second, third, duration] = tracks[voice][topic] ?? tracks.en[topic]
  const starts = [0, second, third]
  const ended = time >= duration && !playing
  const active = time >= third ? 2 : time >= second ? 1 : 0
  const dock = document.getElementById('guide-dock')

  useEffect(() => {
    const el = media.current
    if (!el) return
    function pause() { el?.pause() }
    function onVisibility() { if (document.hidden) pause() }
    window.addEventListener(quietEvent, pause)
    window.addEventListener('pagehide', pause)
    document.addEventListener('visibilitychange', onVisibility)
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('robd2-guide')
      channel.current.onmessage = pause
    }
    return () => {
      pause()
      window.removeEventListener(quietEvent, pause)
      window.removeEventListener('pagehide', pause)
      document.removeEventListener('visibilitychange', onVisibility)
      channel.current?.close()
    }
  }, [])
  useEffect(() => {
    if (media.current) {
      media.current.volume = volume
      media.current.playbackRate = speed
      media.current.defaultPlaybackRate = speed
    }
    localStorage.setItem('guide-speed', String(speed))
    localStorage.setItem('guide-volume', String(volume))
    localStorage.setItem('guide-muted', muted ? 'yes' : 'no')
  }, [speed, volume, muted])

  function seek(position: number) {
    const el = media.current
    if (!el) return
    el.currentTime = position
    setTime(position)
  }

  function play(position?: number) {
    const el = media.current
    if (!el) return
    setFailed(false)
    if (el.error) el.load()
    if (position !== undefined || ended) seek(position ?? 0)
    channel.current?.postMessage('play')
    el.play().catch(error => {
      // A pause or a switch to another topic may interrupt a pending play.
      if (error.name !== 'AbortError' && media.current === el) setFailed(true)
    })
  }

  const action = playing ? t('Pause lesson') : englishOnly ? t('Play English audio') :
    t(ended ? 'Replay lesson' : time ? 'Resume lesson' : 'Play lesson')
  const playButton = <button type="button" className="guide-play" aria-label={action} title={action}
    onClick={() => playing ? media.current?.pause() : play()}>
    {playing ? <Pause fill="currentColor" /> : ended ? <RotateCcw /> : <Play fill="currentColor" />}
  </button>
  const hint = t('Audio unavailable. Follow the written steps or try again.')
  const stepName = t('Step {{number}} of 3', { number: active + 1 })
  const length = timeLabel(Math.ceil(duration))
  const elapsed = ended ? length : timeLabel(time)
  return <>
    <audio ref={media} lang={locales[voice]} src={'/guide/' + locales[voice] + '/' + topic + '.mp3'} preload="none" muted={muted}
      onTimeUpdate={e => setTime(Math.min(duration, e.currentTarget.currentTime))}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onEnded={() => { setPlaying(false); setTime(duration) }}
      onError={() => { setFailed(true); setPlaying(false) }} />
    {mini && dock && createPortal(<section className="guide-mini row" aria-label={t('Audio guide')}>
      {playButton}
      <div className="grow">
        <strong lang={locale}>{title}</strong>{englishOnly && <small> · {t('English audio')}</small>}
        {!failed ? <p lang={locale}>{steps[active]}</p> : <p role="status">{hint}</p>}
      </div>
      <button className="icon" aria-label={t('Expand guide')} title={t('Expand guide')} onClick={expand}><Maximize2 /></button>
      <button className="icon" aria-label={t('Close guide')} title={t('Close guide')} onClick={close}><X /></button>
    </section>, dock)}
    <section className="guide-lesson" aria-label={t('Audio guide')}>
      <div className="row between guide-context">
        <b>{t(areas[lessons[topic].page])}</b>
        {returnHere && <button className="plain link" onClick={returnHere}>{t('On this screen')}</button>}
      </div>
      <h3 lang={locale} aria-live="polite">{title}</h3>
      {englishOnly && <p className="guide-language-note" role="status">
        {t('Spanish text with English audio only.')}
      </p>}
      <div className="guide-console">
        <div className="row">
          {playButton}
          <div className="grow">
            <div className="row between">
              <strong className="row"><AudioLines size={16} />{stepName}</strong>
              <span>{elapsed} / {length}</span>
            </div>
            <input type="range" aria-label={t('Playback position')} min={0} max={duration} step={0.1}
              value={time} aria-valuetext={elapsed + ' / ' + length} onChange={e => seek(e.target.valueAsNumber)} />
          </div>
          <button className="icon" title={t('Stop lesson')} aria-label={t('Stop lesson')}
            onClick={() => { media.current?.pause(); seek(0) }}><Square fill="currentColor" size={15} /></button>
        </div>
        <div className="row between guide-options">
          <div className="row">
            <button type="button" className="icon" aria-label={t(muted || !volume ? 'Unmute narration' : 'Mute narration')}
              onClick={() => { if (!volume) setVolume(0.75); setMuted(volume ? !muted : false) }}>
              {muted || !volume ? <VolumeX /> : <Volume2 />}
            </button>
            <input type="range" min="0" max="1" step="0.05" aria-label={t('Narration volume')}
              value={muted ? 0 : volume} aria-valuetext={Math.round((muted ? 0 : volume) * 100) + '%'}
              onChange={e => { setVolume(e.target.valueAsNumber); setMuted(false) }} />
          </div>
          <select value={speed} aria-label={t('Narration speed')} onChange={e => setSpeed(Number(e.target.value))}>
            {speeds.map(v => <option key={v} value={v}>{v.toLocaleString(i18n.language)}×</option>)}
          </select>
        </div>
      </div>
      {failed && <p className="notice warn" role="status">{hint}</p>}
      <p className="guide-hint">{t('Select a step for a spoken summary.')}</p>
      <ol className="guide-steps">
        {steps.map((line, i) => <li key={i}>
          <button lang={locale} type="button" aria-current={i === active && !ended ? 'step' : undefined}
            title={t('Play from step {{number}}', { number: i + 1 })}
            onClick={() => play(starts[i])}>
            <span aria-hidden="true">{i + 1}</span>{line}
          </button>
        </li>)}
      </ol>
      <div className="guide-footer row between">
        <button className="icon" aria-label={t('Previous lesson')} title={t('Previous lesson')} disabled={!previous}
          onClick={previous}><ChevronLeft /></button>
        <p className="row"><Headphones size={15} />{t('Keep instrument alarms audible.')}</p>
        <button className="icon" aria-label={t('Next lesson')} title={t('Next lesson')} disabled={!next}
          onClick={next}><ChevronRight /></button>
      </div>
    </section>
  </>
}
