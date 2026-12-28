import type { LabPoint } from '../types/index.ts'
import { floorIndex } from './review.ts'

export interface Track {
  label: string
  times: number[]
  values: (number | null)[]
  events: { at: number; label: string }[]
  maxGap: number
}

// CSV is intentionally strict. A misread timestamp or unit would silently
// misalign a flight log and the recording.
function parseCsv(text: string) {
  const rows: string[][] = []
  let value = '', row: string[] = [], quoted = false, closed = false
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? '\n'
    if (quoted) {
      if (ch !== '"') value += ch
      else if (text[i + 1] === '"') { value += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (ch === ',' || ch === '\n' || ch === '\r') {
      row.push(value.trim())
      if (ch !== ',') {
        if (row.length > 1 || row[0]) rows.push(row)
        row = []
      }
      value = ''
      closed = false
    } else if (ch === '"' && !value && !closed) quoted = true
    else if (closed || ch === '"') throw Error('invalid_csv')
    else value += ch
    if (row.length > 64 || value.length > 512 || rows.length > 100001) throw Error('invalid_csv')
  }
  if (quoted) throw Error('invalid_csv')
  return rows
}

function numeric(value: string) {
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) ||
    !Number.isFinite(+value) || Math.abs(+value) > 1e12) throw Error('invalid_csv')
  return +value
}

export function flightTrack(text: string): Track {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''))
  if (!header || !rows.length || new Set(header).size !== header.length) throw Error('invalid_csv')
  const time = header.indexOf('time_s'), alt = header.indexOf('altitude_ft'), event = header.indexOf('event')
  if (time < 0 || alt < 0) throw Error('invalid_csv')
  const track: Track = { times: [], values: [], events: [], label: 'Altitude', maxGap: 3500 }
  for (const row of rows) {
    if (row.length !== header.length) throw Error('invalid_csv')
    const at = numeric(row[time]) * 1000
    if (at < 0 || at > 86400000 || at <= (track.times.at(-1) ?? -1)) throw Error('invalid_csv')
    track.times.push(at)
    track.values.push(row[alt] ? numeric(row[alt]) : null)
    if (row[event]) track.events.push({ at, label: row[event] })
  }
  if (!track.values.some(v => v != null)) throw Error('invalid_csv')
  return track
}

export function labTrack(points: LabPoint[], channel: number, label: string, start: number, rate: number) {
  const maxGap = rate > 0 ? Math.min(3500, 3000 / rate) : 3500
  const track: Track = { label, times: [], values: [], events: [], maxGap }
  for (const [stamp, cells] of points) {
    const at = stamp - start
    if (at < (track.times.at(-1) ?? -Infinity)) throw Error('clock_reset')
    const value = cells[channel]
    track.times.push(at)
    track.values.push(typeof value === 'number' ? value : null)
    if (typeof value === 'string') track.events.push({ at, label: value })
  }
  return track
}

export function trackValue(track: Track, time: number) {
  const i = floorIndex(track.times, time)
  return i < 0 || time - track.times[i] > track.maxGap ? null : track.values[i]
}
