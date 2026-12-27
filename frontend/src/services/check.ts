import type { BenchCheck, CheckReading } from '../types/index.ts'

// The manufacturer uses opposite polarities for the two flags. Never treat
// other nonempty strings, numeric lookalikes or an error as a positive flag.
export function interpretation({ command, reply, error }: CheckReading) {
  if (error || reply == null) return { label: 'Unavailable', tone: 'unknown' }
  if (command === 'GET INFO') return { label: reply, tone: 'identity' }
  if (reply !== '0' && reply !== '1') return { label: 'Unknown reply', tone: 'unknown' }
  if (command === 'GET STATUS') {
    return reply === '0'
      ? { label: 'Ready', tone: 'normal' }
      : { label: 'Not ready', tone: 'warning' }
  }
  return reply === '1'
    ? { label: 'Pressure OK', tone: 'normal' }
    : { label: 'Low pressure', tone: 'warning' }
}

export function checkReport(check: BenchCheck) {
  return JSON.stringify({
    source: check.port ? 'device' : 'demo',
    capturedUTC: new Date(check.ts).toISOString(),
    port: check.port,
    readings: check.readings.map(reading => ({
      ...reading, interpretation: interpretation(reading).label,
    })),
  }, null, 2)
}
