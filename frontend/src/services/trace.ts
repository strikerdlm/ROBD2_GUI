import type { Sample, SerialFrame, Session } from '../types'
import { api } from './api'
import { download } from './telemetry'

export function exportTrace(frames: SerialFrame[]) {
  if (!frames.length) throw Error('no_trace')
  download(JSON.stringify({ schema: 'robd2.trace/1', mode: '9600 8N1', frames }),
    'robd2_serial_' + frames[0].ts + '.json', 'application/json')
}

export function decode(hex: string) {
  return (hex.match(/../g) ?? []).map(b => {
    const byte = parseInt(b, 16)
    return byte >= 32 && byte <= 126 ? String.fromCharCode(byte) :
      byte === 13 ? '\\r' : byte === 10 ? '\\n' : '\\x' + b
  }).join('')
}

interface Result { ts: number; command: string; error?: string; sample?: Sample }

export async function emulate(file: File) {
  if (file.size > 24 * 1024 * 1024) throw Error('invalid_trace')
  const log = await file.text().then(text => JSON.parse(text)).catch(() => null)
  if (log?.schema !== 'robd2.trace/1' || !Array.isArray(log.frames) ||
    !log.frames.length || log.frames.length > 50000) throw Error('invalid_trace')
  const frames = log.frames as SerialFrame[]
  const samples: Sample[] = []
  const failures: Result[] = []
  for (let i = 0; i < frames.length; i += 500) {
    const batch = frames.slice(i, i + 500)
    if (batch.some(f => !f || typeof f.poll !== 'boolean')) throw Error('invalid_trace')
    const results = await api<Result[]>('emulate', {
      frames: batch.map(({ ts, command, responseHex }) => ({ ts, command, responseHex })),
    })
    for (const [offset, result] of results.entries()) {
      if (result.error) failures.push(result)
      else if (result.sample && batch[offset].poll) samples.push({ ...result.sample, seq: samples.length + 1 })
    }
  }
  const session: Session | null = !samples.length ? null : {
    id: 'emulated-' + samples[0].ts, source: 'emulator', status: failures.length ? 'interrupted' : 'complete',
    name: 'RS-232 · ' + samples[0].ts, port: null, count: samples.length, started: samples[0].ts,
    ended: samples[samples.length - 1].ts, samples, markers: [],
  }
  return { failures, session, count: frames.length }
}
