import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Maximize2 } from 'lucide-react'
import { scale, segments } from '../charts/lines'
import { clock, display, metrics, numeric } from '../services/telemetry'
import { eventLabel, quickEvents } from '../services/review'
import type { Marker, Metric, Sample } from '../types'
import { Modal } from './UI'

const pairs = {
  'Vital signs': ['spo2', 'pulse'],
  'Breathing loop': ['o2', 'pressure'],
  'Altitude profile': ['altitude', 'target'],
} as const
export type Group = keyof typeof pairs

interface Props {
  samples: Sample[]
  markers?: Marker[]
  group: Group
  setGroup: (group: Group) => void
  history?: boolean
  paused?: boolean
}

function Plot({ samples, group, markers = [], hidden }: Pick<Props, 'samples' | 'group' | 'markers'> & { hidden: Metric | null }) {
  const { t } = useTranslation()
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 600, height: 230 })
  const [cursor, setCursor] = useState<number | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({
      width: Math.max(220, entry.contentRect.width),
      height: Math.max(130, entry.contentRect.height),
    }))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])

  const { width, height } = size
  const keys = pairs[group]
  const altitude = group === 'Altitude profile'
  const pad = altitude ? 49 : 36
  const top = 12
  const bottom = height - 30
  const left = pad + 6
  const right = width - pad - 6
  const start = samples[0].ts
  const end = samples[samples.length - 1].ts
  const scaleX = (ts: number) => left + (ts - start) / Math.max(1, end - start) * (right - left)
  const bounds = keys.map(key => scale(samples, key))
  if (altitude) bounds[0].high = bounds[1].high = Math.max(bounds[0].high, bounds[1].high)
  const point = cursor == null ? null : samples[Math.min(samples.length - 1, cursor)]
  const px = point ? scaleX(point.ts) : 0
  const ticks = Math.min(samples.length - 1, Math.max(1, Math.floor((right - left) / 86)))
  const formatAxis = (key: Metric, v: number) => numeric(v, 2, 0) +
    (metrics[key].unit === '%' ? '%' : '')

  return <div className="plot" ref={ref} tabIndex={0} role="group"
    aria-label={t('Use arrow keys to inspect readings. See the sample table for values.')}
    onPointerMove={e => {
      const x = e.clientX - e.currentTarget.getBoundingClientRect().left
      const time = start + (x - left) / (right - left) * (end - start)
      let closest = 0
      samples.forEach((s, i) => {
        if (Math.abs(s.ts - time) < Math.abs(samples[closest].ts - time)) closest = i
      })
      setCursor(closest)
    }}
    onPointerLeave={() => setCursor(null)} onBlur={() => setCursor(null)}
    onKeyDown={e => {
      if (e.key === 'Escape') setCursor(null)
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        const next = (cursor ?? samples.length) + (e.key === 'ArrowRight' ? 1 : -1)
        setCursor(Math.max(0, Math.min(samples.length - 1, next)))
      }
    }}>
    <svg width="100%" height="100%" aria-hidden="true">
      {[0, 1, 2, 3, 4].map(n => {
        const y = top + (bottom - top) * n / 4
        return <g key={n}>
          <line x1={left} x2={right} y1={y} y2={y} stroke="var(--grid)" strokeDasharray="4 4" />
          {keys.map((key, i) => {
            if (hidden === key) return null
            const { low, high } = bounds[i]
            return <text key={key} x={i ? right + 10 : left - 10} y={y + 4} textAnchor={i ? 'start' : 'end'}>
              {formatAxis(key, high - (high - low) * n / 4)}
            </text>
          })}
        </g>
      })}
      {Array.from({ length: ticks + 1 }, (_, n) => {
        const time = start + (end - start) * n / Math.max(1, ticks)
        return <text key={n} x={scaleX(time)} y={height - 4} textAnchor="middle">{clock(time)}</text>
      })}
      {markers.filter(m => m.ts >= start && m.ts <= end).map((m, i) =>
        <line key={i} x1={scaleX(m.ts)} x2={scaleX(m.ts)} y1={top} y2={bottom}
          stroke="var(--muted)" strokeDasharray="2 4" />)}
      {keys.map((key, i) => {
        if (hidden === key) return null
        const { low, high } = bounds[i]
        const y = (v: number) => bottom - (v - low) / (high - low) * (bottom - top)
        const lines = segments(samples, key, scaleX, y)
        const { color } = metrics[key]
        return <g key={key}>
          <defs><linearGradient id={id + key} x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".13" /><stop offset="1" stopColor={color} stopOpacity=".008" />
          </linearGradient></defs>
          {lines.map(({ path, from, to, lastY }, index) =>
            <g key={index}>
              {key !== 'target' && <path fill={'url(#' + id + key + ')'} d={path + ' V' + bottom + ' H' + from + 'Z'} />}
              <path d={path} fill="none" stroke={color} strokeWidth="2.15" strokeDasharray={key === 'target' ? '6 5' : undefined} strokeLinecap="round" strokeLinejoin="round" />
              {(from === to || (index === lines.length - 1 && samples.at(-1)?.[key] != null)) &&
                <g><circle cx={to} cy={lastY} r="7" fill={color} opacity=".15" />
                  <circle cx={to} cy={lastY} r="4" fill={color} stroke="var(--card)" strokeWidth="1.5" /></g>}
            </g>)}
          {point && point[key] != null && <circle cx={px} cy={y(point[key])} r="4" fill={color} />}
        </g>
      })}
      {point && <line x1={px} x2={px} y1={top} y2={bottom} stroke="var(--muted)" strokeDasharray="4 4" />}
    </svg>
    {point && <div className="tooltip" role="status" style={{ left: Math.min(width - 198, Math.max(0, px > width / 2 ? px - 207 : px + 12)) }}>
      <b>{clock(point.ts)} UTC</b>
      {keys.map(key => key !== hidden && <div key={key} className="row between"><span>{t(metrics[key].label)}</span>
        <strong>{display(point[key], key)} {metrics[key].unit}</strong></div>)}
      {markers.filter(m => m.seq === point.seq).map((m, i) =>
        <p key={i}>{m.kind && m.kind in quickEvents ? t(eventLabel(m)) : m.label}</p>)}
    </div>}
  </div>
}

export function Trends({ samples, group, setGroup, markers, history, paused }: Props) {
  const { t } = useTranslation()
  const [minutes, setMinutes] = useState(history ? 0 : 5)
  const [expanded, setExpanded] = useState(false)
  const [hidden, setHidden] = useState<Metric | null>(null)
  const [offset, setOffset] = useState(0)
  const span = minutes * 60000
  const latest = samples.at(-1)?.ts ?? 0
  const maxOffset = span && (history || paused) ? Math.max(0, latest - span - samples[0].ts) : 0
  const end = latest - Math.min(maxOffset, offset)
  const data = minutes ? samples.filter(sample => sample.ts >= end - span && sample.ts <= end) : samples
  function contents(big: boolean) {
    return <>
      <div className="row between wrap chart-tools">
        <label className="group-select row">
          {t(group)} <ChevronDown size={16} />
          <select aria-label={t('Chart signals')} value={group} onChange={e => setGroup(e.target.value as Group)}>
            {Object.keys(pairs).map(k => <option key={k} value={k}>{t(k)}</option>)}
          </select>
        </label>
        <div className="row">
          <div className="segments" role="group" aria-label={t('Chart window')}>
            {[1, 5, 10, 30, ...(history ? [0] : [])].map(m => <button key={m} aria-pressed={minutes === m}
              onClick={() => { setMinutes(m); setOffset(0) }}>{m ? m + 'm' : t('All')}</button>)}
          </div>
          {!big && <button className="icon" aria-label={t('Expand chart')} title={t('Expand chart')}
            onClick={() => setExpanded(true)}><Maximize2 size={17} /></button>}
        </div>
      </div>
      <div className="legend row">
        {pairs[group].map((key, i) => <button key={key} className="row plain" aria-pressed={hidden !== key}
          title={t(i === 0 ? 'Left axis' : 'Right axis')}
          onClick={() => setHidden(hidden === key ? null : key)}>
          <i style={{ background: metrics[key].color }} />{t(metrics[key].label)} ({metrics[key].unit})
        </button>)}
      </div>
      {data.length ? <Plot samples={data} markers={markers} group={group} hidden={hidden} /> : <p className="empty">{t('No samples yet')}</p>}
      {maxOffset > 0 && <label className="row timeline">
        {clock(end - span)}
        <input type="range" aria-label={t('Move time window')} min={0} max={maxOffset} step="any"
          value={Math.max(0, maxOffset - offset)} onChange={e => setOffset(maxOffset - e.target.valueAsNumber)} />
        {clock(end)}
      </label>}
    </>
  }
  return <section className="card trends">
    {contents(false)}
    {expanded && <Modal guide="trends" title={t('Trends')} large close={() => setExpanded(false)}>{contents(true)}</Modal>}
  </section>
}
