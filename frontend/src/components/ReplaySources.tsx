import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileSpreadsheet, Film, Network, X } from 'lucide-react'
import type { LabPoint, Session } from '../types'
import { sensorNames } from '../services/capture'
import { loadSignal } from '../services/api'
import { flightTrack, labTrack, type Track } from '../services/external'
import { download, numeric } from '../services/telemetry'
import { Problem } from './UI'

export interface Overlay { track: Track; offset: number; unit: string }
export interface Clip { file: File; offset: number }

function Offset({ value, change, title }: { value: number; change: (v: number) => void; title: string }) {
  const { t } = useTranslation()
  return <label>{title} · {t('Offset (s)')}
    <input type="number" min="-86400" max="86400" step="any" defaultValue={value / 1000}
      onChange={e => {
        if (e.target.validity.valid && Number.isFinite(e.target.valueAsNumber)) change(e.target.valueAsNumber * 1000)
      }} onBlur={e => { e.currentTarget.value = String(value / 1000) }} />
  </label>
}

export function LinkedVideo({ clip, at, playing, speed }: {
  clip: Clip; at: number; playing: boolean; speed: number
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLVideoElement>(null)
  const [length, setLength] = useState(0)
  const [failed, setFailed] = useState(false)
  const position = (at - clip.offset) / 1000
  const visible = position >= 0 && position < length
  useEffect(() => {
    const el = ref.current!
    const url = URL.createObjectURL(clip.file)
    el.src = url
    return () => { el.pause(); el.removeAttribute('src'); el.load(); URL.revokeObjectURL(url) }
  }, [clip.file])
  useEffect(() => {
    const el = ref.current!
    if (failed || !visible) { el.pause(); return }
    try { el.playbackRate = speed }
    catch { el.pause(); el.currentTime = position; return }
    if (Math.abs(el.currentTime - position) > (playing ? .16 * Math.max(speed, 1) : .01)) el.currentTime = position
    if (playing && el.paused) void el.play().catch(e => { if (e.name !== 'AbortError') setFailed(true) })
    else if (!playing && !el.paused) el.pause()
  }, [position, playing, speed, visible, failed])
  return <div className="linked-video">
    <video ref={ref} muted playsInline preload="metadata" aria-label={t('Linked video')}
      onLoadedMetadata={e => setLength(e.currentTarget.duration)} onError={() => setFailed(true)}
      style={{ visibility: visible && !failed ? 'visible' : 'hidden' }} />
    {(!visible || failed) && <span>{t(failed ? 'Cannot play this video.' : 'Outside video coverage')}</span>}
  </div>
}

export function ReplaySources({ session, video, setVideo, flight, setFlight, lab, setLab }: {
  session: Session
  video: Clip | null
  setVideo: (v: Clip | null) => void
  flight: Overlay | null
  setFlight: (v: Overlay | null) => void
  lab: Overlay | null
  setLab: (v: Overlay | null) => void
}) {
  const { t } = useTranslation()
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stream, setStream] = useState(0)
  const sensors = session.details?.sensors
  const mapped = sensors?.find(b => b.stream === stream)
  const [channel, setChannel] = useState(mapped?.channel ?? 0)
  const [points, setPoints] = useState<LabPoint[]>([])
  const streams = session.details?.streams
  const stats = session.details?.streamStats?.[stream]
  const info = streams?.[stream]

  function select(values: LabPoint[], channel: number) {
    if (!info) return
    setLab(null)
    setError(null)
    setChannel(channel)
    const label = stats?.labels?.[channel]
    try {
      if (!values.length) throw Error('no_signal')
      const track = labTrack(values, channel, info.name + ' · ' + (label?.name ?? (channel + 1)), session.started, info.rate)
      setLab({ track, offset: 0, unit: label?.unit ?? '' })
    } catch (e) { setError((e as Error).message) }
  }
  async function load() {
    setBusy(true)
    try {
      const rows = await loadSignal(session.id, stream)
      setPoints(rows)
      select(rows, channel)
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  return <section className="stack source-editor">
    <p>{t('Files stay in this tab. Positive offsets move a source later. Verify alignment with a shared event. The two-second poll limits timing precision.')}</p>
    <Problem code={error} />
    <div className="columns">
      <div className="stack">
        <h3 className="row"><FileSpreadsheet />{t('Simulator log')}</h3>
        <p>{t('CSV with elapsed seconds, altitude in feet and optional events.')}</p>
        <div className="row wrap">
          <label className="file-select">{t('Open CSV')}
            <input aria-label={t('Open CSV')} type="file" accept=".csv" onChange={async e => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (!file) return
              setError(null)
              setFlight(null)
              try {
                if (file.size > 12 * 1024 * 1024) throw Error('invalid_csv')
                const track = flightTrack(await file.text())
                setFlight({ track, offset: 0, unit: 'ft' })
              } catch { setError('invalid_csv') }
            }} />
          </label>
          <button className="plain link" onClick={() => download(
            'time_s,altitude_ft,event\r\n0,0,Start\r\n2,120,\r\n4,255,Cue\r\n', 'flight_example.csv')}>{t('CSV example')}</button>
        </div>
        {flight && <div className="row end-align">
          <Offset title={t('Simulator')} value={flight.offset} change={offset => setFlight({ ...flight, offset })} />
          <button className="icon" aria-label={t('Remove log')} onClick={() => setFlight(null)}><X /></button>
        </div>}
      </div>
      <div className="stack">
        <h3 className="row"><Film />{t('Local video')}</h3>
        <label className="row">
          <input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setVideo(null) }} />
          {t('I have permission to review this video.')}</label>
        {!video ? <label className="file-select">{t('Choose video')}
          <input type="file" disabled={!consent} aria-label={t('Choose video')} accept="video/*" onChange={e => {
            const file = e.target.files?.[0]
            if (file) setVideo({ file, offset: 0 })
          }} />
        </label> : <div className="row end-align">
          <Offset title={t('Video')} value={video.offset} change={offset => setVideo({ ...video, offset })} />
          <button className="icon" aria-label={t('Remove video')} onClick={() => setVideo(null)}><X /></button>
        </div>}
      </div>
    </div>
    {streams && info && <>
      <h3 className="row"><Network />{t('Lab streams')}</h3>
      <div className="row wrap end-align">
        <label className="grow">{t('Stream')}
          <select value={stream} disabled={busy} onChange={e => {
            setStream(+e.target.value)
            setChannel(sensors?.find(b => b.stream === +e.target.value)?.channel ?? 0)
            setLab(null); setPoints([]); setError(null)
          }}>
            {streams.map((s, i) => <option value={i} key={i}>{s.name} · {s.type}</option>)}
          </select>
        </label>
        <label className="grow">{t('Channel')}
          <select disabled={busy} value={channel} onChange={e => {
            if (points.length) select(points, +e.target.value)
            else setChannel(+e.target.value)
          }}>
            {Array.from({ length: info.channels }, (_, i) =>
              <option value={i} key={i}>{stats?.labels?.[i]?.name ?? i + 1}</option>)}
          </select>
        </label>
        {!lab ? <button disabled={busy} onClick={load}>{t(busy ? 'Loading…' : 'Overlay channel')}</button> : <>
          <Offset key={channel} title="LSL" value={lab.offset} change={offset => setLab({ ...lab, offset })} />
          <button className="icon" aria-label={t('Remove channel')} onClick={() => setLab(null)}><X /></button>
        </>}
      </div>
      {mapped && mapped.channel === channel && <p>
        {t(sensorNames[mapped.role])} · {mapped.unit} · {t('Passed format checks')} {stats?.sensor?.accepted ?? '—'} / {stats?.count ?? '—'}
        {' · '}{t('The overlay shows the original channel, including values that failed format checks.')}
      </p>}
      <p>{numeric(info.rate, 9, 0)} Hz · {stats?.count ?? '—'} {t('samples')} · {t('Dropped locally')} {stats?.dropped ?? '—'} · {t('Last clock correction')} {numeric(stats?.correction, 6)} s</p>
    </>}
  </section>
}
