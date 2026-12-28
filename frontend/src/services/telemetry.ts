import type { Marker, Metric, Sample, Source } from '../types/index.ts'

export const metrics = {
  spo2: { label: 'SpO₂', unit: '%', color: '#306bf5', digits: 1 },
  pulse: { label: 'Pulse rate', unit: 'bpm', color: '#ed4969', digits: 0 },
  o2: { label: 'O₂ concentration', unit: '%', color: '#009f85', digits: 2 },
  pressure: { label: 'Loop pressure', unit: 'inH₂O', color: '#8955e7', digits: 2 },
  altitude: { label: 'Altitude', unit: 'ft', color: '#306bf5', digits: 0 },
  target: { label: 'Target altitude', unit: 'ft', color: '#c47811', digits: 0 },
} as const

export function clock(ts: number) {
  return new Date(ts).toISOString().slice(11, 19)
}

export function duration(seconds: number | null) {
  if (seconds == null) return '—'
  const n = Math.max(0, Math.floor(seconds))
  const parts = [Math.floor(n / 60) % 60, n % 60]
  if (n >= 3600) parts.unshift(Math.floor(n / 3600))
  return parts.map(v => String(v).padStart(2, '0')).join(':')
}

// Keep protocol and machine-readable export formats invariant. The live UI and
// printout follow the selected language, including decimal and group separators.
const formats = new Map<string, Intl.NumberFormat>()
function displayLocale() {
  return typeof document !== 'undefined' && document.documentElement.lang === 'es' ? 'es-CO' : 'en-US'
}

export function numeric(value: number | null | undefined, digits: number, min = digits) {
  if (value == null || !Number.isFinite(value)) return '—'
  const locale = displayLocale()
  const key = [locale, digits, min].join('/')
  let format = formats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: digits })
    formats.set(key, format)
  }
  return format.format(value)
}

// External channels have arbitrary units. A fixed number of decimal places
// can make a valid low-amplitude signal look like a flat zero.
export function signalValue(value: number | null) {
  if (value == null || !Number.isFinite(value)) return '—'
  const locale = displayLocale()
  const magnitude = Math.abs(value)
  const notation = magnitude >= 1e7 || (magnitude > 0 && magnitude < .0001) ? 'scientific' : 'standard'
  const key = locale + '/' + notation
  let format = formats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, { notation, maximumSignificantDigits: 5 })
    formats.set(key, format)
  }
  return format.format(value)
}

export function display(value: number | null | undefined, metric: Metric) {
  return numeric(value, metrics[metric].digits)
}

export function stats(samples: Sample[], key: Metric) {
  const values = samples.map(v => v[key]).filter(v => v != null).sort((a, b) => a - b)
  const count = values.length
  if (!count) return null
  const mean = values.reduce((sum, v) => sum + v, 0) / count
  const std = Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / count)
  const min = values[0]
  const max = values[count - 1]
  const quantile = (q: number) => {
    const i = (count - 1) * q
    return values[Math.floor(i)] + (i % 1) * (values[Math.ceil(i)] - values[Math.floor(i)])
  }
  const bins = Array<number>(max === min ? 1 : 16).fill(0)
  for (const v of values) {
    const index = max === min ? 0 : Math.min(bins.length - 1, Math.floor((v - min) / (max - min) * bins.length))
    bins[index]++
  }
  return { count, min, max, mean, std, cv: mean ? 100 * std / Math.abs(mean) : null,
    median: quantile(.5), q1: quantile(.25), q3: quantile(.75), bins }
}

// Prevent text in device replies, session names and notes from being evaluated
// as spreadsheet formulas. Numeric readings (including negatives) stay numeric.
function csvCell(value: string | number | null) {
  if (value == null) return ''
  if (typeof value === 'number') return String(value)
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function csv(rows: (string | number | null)[][]) {
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function sampleCsv(samples: Sample[], source: Source, name = '', markers: Marker[] = []) {
  const events = new Map<number, string[]>()
  for (const item of markers) {
    const notes = events.get(item.seq) ?? []
    notes.push(new Date(item.ts).toISOString() + ' ' + item.label)
    events.set(item.seq, notes)
  }
  return csv([
    ['source', 'session', 'sequence', 'captured_utc', 'time_s', 'device_time', 'program',
      'altitude_ft', 'target_ft', 'o2_pct', 'loop_pressure_inH2O', 'step_elapsed_s',
      'step_remaining_s', 'spo2_pct', 'pulse_bpm', 'markers_utc', 'raw_reply'],
    ...samples.map(s => [source, name, s.seq, new Date(s.ts).toISOString(),
      (s.ts - samples[0].ts) / 1000, s.deviceTime, s.program, s.altitude, s.target,
      s.o2, s.pressure, s.elapsed, s.remaining, s.spo2, s.pulse,
      events.get(s.seq)?.join(' | ') ?? '', s.raw]),
  ])
}

export function download(text: string, name: string, mime = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[^a-z0-9._-]/gi, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
