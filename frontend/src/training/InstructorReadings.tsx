import { useTranslation } from 'react-i18next'
import { segments, scale } from '../charts/lines'
import { display, metrics } from '../services/telemetry'
import type { Metric, Sample } from '../types'

const channels: Metric[] = ['altitude', 'target', 'o2', 'pressure', 'spo2', 'pulse']
const colors = ['#89b7ff', '#ffd58c', '#59debf', '#c1a7ff', '#64d2fc', '#ffa1b8']

export function InstructorReadings({ samples, active }: { samples: Sample[]; active: boolean }) {
  const { t } = useTranslation()
  const latest = active && samples.at(-1)
  const recent = active ? samples.slice(-30) : []
  return <section className="readings" aria-label={t('Live monitor')}>
    {channels.map((key, i) => {
      const limits = scale(recent, key)
      const paths = segments(recent, key,
        (_, n) => 155 - (recent.length - 1 - n) * 5.2,
        v => 22 - 19 * (v - limits.low) / (limits.high - limits.low))
      return <div key={key}>
        <span>{t(key === 'altitude' ? 'Simulated altitude' : metrics[key].label)}</span>
        <b>{latest ? display(latest[key], key) : '—'} <small>{metrics[key].unit}</small></b>
        <svg viewBox="0 0 158 25" preserveAspectRatio="none" aria-hidden="true">
          {paths.map(({ path, from, to, lastY }, n) => <g key={n}>
            <path d={path} fill="none" stroke={colors[i]} strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <circle cx={to} cy={lastY} r={from === to ? 2 : 2.3} fill={colors[i]} />
          </g>)}
        </svg>
      </div>
    })}
  </section>
}
