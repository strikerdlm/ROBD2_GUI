import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Flag, Mountain } from 'lucide-react'
import { cues, profile } from '../services/programs'
import { duration, numeric } from '../services/telemetry'
import type { Plan } from '../types'

interface Props {
  plan: Plan
  selected?: number
  select?: (i: number) => void
}

export function ProfileChart({ plan, selected, select }: Props) {
  const { t } = useTranslation()
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(700)
  const id = useId()
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.max(230, Math.round(entry.contentRect.width)))
    })
    observer.observe(plot.current!)
    return () => observer.disconnect()
  }, [])
  const { rows, seconds, points } = profile(plan)
  const active = selected === undefined ? null : rows[selected]
  const jumps = rows.filter(r => r.jump).length
  const compact = width < 540
  const left = compact ? 46 : 53, right = width - (seconds >= 3600 ? 44 : 28)
  const base = 153
  const peak = Math.max(...points.map(p => p.altitude), 30)
  const round = 10 ** Math.floor(Math.log10(peak / 3))
  const tick = round * Math.ceil(peak / 3 / round)
  const x = (at: number) => left + (right - left) * at / Math.max(seconds, 0.0001)
  const y = (alt: number) => base - 115 * alt / (tick * 3)
  const text = (s: number) => (Number.isInteger(s) ? '' : '≈') + duration(Math.round(s))
  const n = Math.max(2, Math.floor((right - left) / (seconds < 3600 ? 69 : 104)))
  const spacing = [1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1800, 3600, 7200]
    .find(interval => interval * n >= seconds) ?? Math.ceil(seconds / n)
  const times = Array.from({ length: n }, (_, i) => i * spacing)
    .filter(s => x(seconds) - x(s) > (seconds >= 3600 ? 80 : 47))
  const marks = rows.filter(r => !!r.cue)
  const flags = marks.filter((r, i) => !i || x(r.start) - x(marks[i - 1].start) >= 18)
  return <section className="studio-chart card">
    <div className="row between">
      <h2 className="row"><Mountain />{t('Planned altitude')} <small>· ft</small></h2>
      <strong><small>{t('Total time')}</small> {text(seconds)}</strong>
    </div>
    <div ref={plot}>
      <svg viewBox={'0 0 ' + width + ' 185'} width="100%" role="img" aria-label={t('Altitude profile')}>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#52a9ff" stopOpacity=".48" />
            <stop offset="1" stopColor="#2995ef" stopOpacity=".09" />
          </linearGradient>
        </defs>
        {active && <rect x={x(active.start)} y="5" width={Math.max(1, x(active.end) - x(active.start))}
          height={base} rx="5" fill="#5baaff" opacity=".24" />}
        {[0, 1, 2, 3].map(k => <g key={k}>
          <line x1={left} y1={y(tick * k)} x2={right} y2={y(tick * k)} stroke="#d2e3ff44" strokeDasharray={k ? '4 4' : undefined} />
          <text x={left - 8} y={y(tick * k) + 4} textAnchor="end">{numeric(tick * k, 0)}</text>
        </g>)}
        {[...times, seconds].map(s => <g key={s}>
          <line x1={x(s)} x2={x(s)} y1={29} y2={base} stroke="#d3e6ff2f" />
          <text x={x(s)} y="177" textAnchor="middle">{text(s)}</text>
        </g>)}
        <polygon points={points.map(p => x(p.seconds) + ',' + y(p.altitude)).join(' ') + ' ' + x(seconds) + ',' + base}
          fill={'url(#' + id + ')'} />
        {rows.map(r => <g key={r.i}>
          {r.jump && <line x1={x(r.start)} x2={x(r.start)} y1={y(r.from)} y2={y(r.altitude)}
            stroke="#ffbb57" strokeWidth="3" strokeDasharray="5 4" />}
          <line x1={x(r.start)} x2={x(r.end)} y1={y(r.mode === 'HLD' ? r.altitude : r.from)} y2={y(r.altitude)}
            stroke={active === r ? '#fff' : '#6ae6da'} strokeWidth={active === r ? 4 : 3} strokeLinecap="round" />
          {(r.jump || !r.i) && <circle cx={x(r.start)} cy={y(r.jump ? r.altitude : r.from)}
            r="4" fill={r.jump ? '#ffbd51' : '#6ae6da'} stroke="#102748" strokeWidth="1.6" />}
          <circle cx={x(r.end)} cy={y(r.altitude)} r="4" fill={active === r ? 'white' : '#6ae6da'} stroke="#102748" strokeWidth="1.6" />
        </g>)}
        {flags.map(r => <Flag key={r.i} x={x(r.start) - 3} y={8} size={14} color="#dfebff" fill={r === active ? '#dfebff' : '#dfebff33'} />)}
        {active && x(active.end) - x(active.start) > 76 &&
          <g transform={'translate(' + x((active.start + active.end) / 2) + ',5)'}>
            <rect x="-22" width="44" height="21" rx="6" fill="#e9f2ff" />
            <text textAnchor="middle" y="15" className="studio-number">#{String(active.i + 1).padStart(2, '0')}</text>
          </g>}
        {select && rows.map(r => <rect key={r.i} className="studio-hit" x={x(r.start)} y={2}
          width={Math.max(0, x(r.end) - x(r.start))} height={base + 4} onClick={() => select(r.i)}>
          <title>{t('Step')} {r.i + 1} · {r.mode} · {numeric(r.altitude, 0)} ft {r.cue && '· ' + t(cues[r.cue])}</title>
        </rect>)}
      </svg>
    </div>
    <div className="studio-key row wrap">
      <span><i />{t('Profile')}</span>
      {active && <span><i className="selected" />{t('Step')} {String(active.i + 1).padStart(2, '0')}</span>}
      {!!jumps && <span><i className="jump" />{t('Direct jump')} × {jumps}</span>}
      {!!marks.length && <span><Flag size={14} />{t('Instructor cue')}</span>}
    </div>
  </section>
}
