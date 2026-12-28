import { memo, useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { channel, extent, geometry, type Series } from '../charts/replay'
import { type Timeline, pointAt } from '../services/review'
import { trackValue, type Track } from '../services/external'
import { display, metrics } from '../services/telemetry'
import type { Metric } from '../types'

const Paths = memo(function Paths({ primary, secondary, end, y }: {
  primary: Series; secondary?: Series; end: number; y: (v: number) => number
}) {
  const id = useId()
  const { paths, gaps } = geometry(primary, end, y)
  const overlay = secondary && geometry(secondary, end, y)
  return <svg className="replay-path" aria-hidden="true" viewBox="0 0 1200 100" preserveAspectRatio="none">
    <defs>
      <linearGradient id={id} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".19" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
      <pattern id={id + '-gap'} width="10" height="10" patternUnits="userSpaceOnUse">
        <rect width="10" height="10" fill="var(--amber-bg)" />
        <path d="M0 10L10 0" stroke="var(--amber)" opacity=".4" />
      </pattern>
    </defs>
    <path d="M0 50H1200" stroke="var(--grid)" strokeDasharray="5 6" />
    {gaps.map(({ x, width }, i) => <rect x={x} y={0} key={i} width={width} height={100} fill={'url(#' + id + '-gap)'} />)}
    {paths.map(({ line, start, stop }, i) => start !== stop && <path key={i}
      fill={'url(#' + id + ')'} d={line + 'L' + stop + ' 100H' + start + 'Z'} />)}
    {[overlay, { paths }].map((curve, idx) => curve?.paths.map(({ line, start, stop, lastY }, i) =>
      start === stop ? <circle key={i} cx={start} cy={lastY} r="3" fill={idx ? 'currentColor' : 'var(--muted)'} /> :
        <path key={i} d={line} stroke={idx ? 'currentColor' : 'var(--muted)'} fill="none"
          strokeDasharray={idx ? undefined : '5 4'} vectorEffect="non-scaling-stroke"
          strokeWidth={idx ? 1.9 : 1.5} strokeLinejoin="round" />))}
  </svg>
})

function Row({ primary, secondary, end, at, value, other, format, label, unit, color }: {
  primary: Series; secondary?: Series; end: number; at: number; value: number | null
  other?: number | null; format: (v: number | null) => string; label: string; unit: string; color: string
}) {
  const { y, lo, hi } = useMemo(() => extent(secondary ? [primary, secondary] : [primary], end),
    [primary, secondary, end])
  return <div className="replay-line">
    <div className="replay-label">
      <span title={label}><i className="dot" style={{ color }} />{label}</span>
      <strong>{format(value)} <small>{unit}</small></strong>
      {secondary && <small>B · {format(other ?? null)}</small>}
    </div>
    <div className="replay-signal" style={{ color }} title={Number.isFinite(lo) ? format(lo) + ' – ' + format(hi) + ' ' + unit : '—'}>
      <Paths primary={primary} secondary={secondary} y={y} end={end} />
      {value != null && Number.isFinite(lo) && <span className="play-dot"
        style={{ top: y(value) + '%', left: (100 * at / Math.max(1, end)) + '%' }} />}
    </div>
  </div>
}

export function ReplayTrace({ a, b, shift, at, metric }: {
  a: Timeline; b: Timeline | null; shift: number; at: number; metric: Metric
}) {
  const { t } = useTranslation()
  const primary = useMemo(() => channel(a, metric), [a, metric])
  const secondary = useMemo(() => b ? channel(b, metric, shift) : undefined, [b, metric, shift])
  const value = pointAt(a, at)?.[metric] ?? null
  const other = b ? pointAt(b, at - shift)?.[metric] : null
  return <Row {...metrics[metric]} label={t(metric === 'o2' ? 'Loop O₂' : metrics[metric].label)} primary={primary} secondary={secondary}
    value={value} other={other} at={at} end={a.end} format={v => display(v, metric)} />
}

export function ExternalTrace({ track, shift, at, end, unit, simulator }: {
  track: Track; shift: number; at: number; end: number; unit: string; simulator?: boolean
}) {
  const { t } = useTranslation()
  const primary = useMemo(() => ({ ...track, shift,
    broken: (i: number) => track.times[i] - track.times[i - 1] > track.maxGap }), [track, shift])
  return <Row label={simulator ? t('Simulator') : track.label} unit={unit} color="#b57420" at={at} end={end}
    primary={primary} value={trackValue(track, at - shift)} format={v => v == null ? '—' : String(+v.toPrecision(5))} />
}
