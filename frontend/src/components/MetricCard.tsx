import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Droplets, Gauge, HeartPulse, Wind } from 'lucide-react'
import type { Sample } from '../types'
import { display, metrics } from '../services/telemetry'
import { segments } from '../charts/lines'

const icons = { spo2: Droplets, pulse: HeartPulse, o2: Wind, pressure: Gauge }
export type Sensor = keyof typeof icons

export function MetricCard({ sensor, samples, onClick }: {
  sensor: Sensor; samples: Sample[]; onClick: () => void
}) {
  const id = useId()
  const { t } = useTranslation()
  const Icon = icons[sensor]
  const { label, unit, color } = metrics[sensor]
  const recent = samples.slice(-40)
  const value = recent.at(-1)?.[sensor]
  const values = recent.map(s => s[sensor]).filter(v => v != null)
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  const start = recent[0]?.ts ?? 0
  const end = recent.at(-1)?.ts ?? start
  const lines = segments(recent, sensor,
    ts => (ts - start) / Math.max(1, end - start) * 98 + 1,
    v => span ? 37 - (v - min) * 32 / span : 20)

  return <button className="card metric" onClick={onClick} title={t('View trend') + ' · ' + t(label)}>
    <span className="row metric-name"><span className="tint" style={{ color }}><Icon /></span>{t(label)}</span>
    <span className="metric-bottom">
      <span className="reading">{display(value, sensor)} <small>{unit}</small></span>
      <svg aria-hidden="true" className="spark" viewBox="0 0 100 48" preserveAspectRatio="none">
        <defs><linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".24" /><stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient></defs>
        {lines.map(({ path, from, to, lastY }, i) => <g key={i}>
          <path d={path + ' V48 H' + from + 'Z'} fill={'url(#' + id + ')'} />
          <path d={path} stroke={color} strokeWidth="1.85" vectorEffect="non-scaling-stroke" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {from === to && <circle cx={from} cy={lastY} r={2} fill={color} />}
        </g>)}
      </svg>
    </span>
  </button>
}
