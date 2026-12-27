import assert from 'node:assert/strict'
import test from 'node:test'
import { segments, scale } from '../src/charts/lines.ts'
import { budget, defaults, flows, physiology } from '../src/services/calculations.ts'
import { demoReply, simulate } from '../src/services/simulator.ts'
import { csv, display, duration, sampleCsv, stats } from '../src/services/telemetry.ts'

const start = Date.UTC(2026, 0, 15)
const samples = Array.from({ length: 8 }, (_, i) => simulate(i + 1, start + i * 2000))

test('synthetic history has a matching protocol reply and monotonic step times', () => {
  const first = samples[0]
  assert.equal(first.deviceTime, '01-15-26 00:00:00')
  assert.equal(first.raw.split(',').length, 10)
  assert.equal(demoReply(first, 'GET RUN ALL'), first.raw)
  assert.equal(demoReply(first, 'GET RUN PULSE'), String(first.pulse))
  assert.equal(first.elapsed, 0)
  assert.equal(samples[1].remaining, first.remaining - 2)
  assert.equal(simulate(301, start).altitude, 12500)
})

test('CSV retains UTC, device clock, all fields and markers, escaping untrusted labels', () => {
  const rows = sampleCsv([{ ...samples[0], spo2: null }, samples[1]], 'device', '=1+1', [
    { label: 'note, "one"', seq: 1, ts: start },
    { label: 'two', seq: 1, ts: start + 10 },
  ])
  assert.match(rows, /"device","'=1\+1",1,"2026-01-15T00:00:00.000Z",0,"01-15-26 00:00:00"/)
  assert.match(rows, /,0,360,,/)
  assert.match(rows, /note, ""one"" \| .* two/)
  assert.match(rows, /"2026-01-15T00:00:02.000Z",2,/)
  assert.equal(csv([[-2.3, ' -1', null, '@cmd', 'a\nb']]), '-2.3,"\' -1",,"\'@cmd","a\nb"\r\n')
})

test('no joining across lost samples, time gaps or probe dropouts', () => {
  const data = samples.map(s => ({ ...s }))
  data[1].spo2 = null
  data.splice(3, 1)
  data[4].ts += 1800
  const parts = segments(data, 'spo2', v => v, v => v)
  assert.equal(parts.length, 4)
  assert.equal(parts[0].from, parts[0].to)
  assert.equal(parts[1].from, data[2].ts)
  assert.equal(parts.at(-1).to, data.at(-1).ts)
  assert.ok(scale([{ ...data[0], spo2: 43 }], 'spo2').low <= 43)
  assert.ok(scale([{ ...data[0], pressure: -0.1 }], 'pressure').low < 0)
})

test('constant and missing channels do not generate invalid histogram or CV', () => {
  assert.equal(stats([{ spo2: null }], 'spo2'), null)
  const data = stats([{ pressure: 0 }, { pressure: 0 }], 'pressure')
  assert.deepEqual(data.bins, [2])
  assert.equal(data.std, 0)
  assert.equal(data.cv, null)
  const distribution = stats([100, 96, 92, null].map(spo2 => ({ spo2 })), 'spo2')
  assert.equal(distribution.count, 3)
  assert.equal(distribution.median, 96)
  assert.equal(distribution.q1, 94)
  assert.equal(distribution.q3, 98)
  assert.equal(distribution.bins.reduce((a, b) => a + b, 0), 3)
  assert.equal(duration(3601), '01:00:01')
  assert.equal(display(null, 'pulse'), '—')
})

test('Appendix H flow points, interpolation and domain', () => {
  assert.deepEqual(flows(0), { air: 50, nitrogen: 0, ventilation: 7 })
  assert.equal(flows(10000).air, 24.8)
  assert.equal(flows(25000).nitrogen, 33.6)
  assert.equal(flows(34000).nitrogen, 45.1)
  assert.equal(flows(2500).nitrogen, 2.65)
  assert.throws(() => flows(-1), RangeError)
  assert.throws(() => flows(35000), RangeError)
})

test('whole-session budgets skip unused gases and convert liters to cubic meters', () => {
  const result = budget({ ...defaults, altitude: 0, recovery: 0, airPrice: 100,
    minutes: 20, students: 3, weeks: 2, margin: 20 })
  assert.equal(result.capacity, 10)
  assert.deepEqual(result.volumes, [1, 0, 0])
  assert.deepEqual(result.totals, [6, 0, 0])
  assert.equal(result.total, 600)
  assert.equal(result.withMargin, 720)
})

test('sea level gas model and nonphysical high-altitude inputs', () => {
  const sea = physiology(0, 40)
  assert.equal(sea.pressure, 760)
  assert.equal(sea.pao2, 713 * .2095 - 50)
  assert.ok(sea.saturation > 97 && sea.saturation < 98)
  assert.equal(physiology(34000, 40).saturation, null)
})
