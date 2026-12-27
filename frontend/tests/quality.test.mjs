import assert from 'node:assert/strict'
import test from 'node:test'
import { assess, breakCsv } from '../src/services/quality.ts'
import { segments } from '../src/charts/lines.ts'

const sample = (seq, ts) => ({ seq, ts, pulse: 72, spo2: 98, pressure: 0 })

test('a single reading has no interval and requires both oximeter fields to count a pair', () => {
  assert.deepEqual(assess([]), { breaks: [], longest: null, paired: 0, count: 0 })
  const row = { ...sample(7, 0), pulse: null }
  assert.deepEqual(assess([row]), { breaks: [], longest: null, paired: 0, count: 1 })
  assert.equal(assess([row, { ...sample(8, 2000), spo2: null }, sample(9, 4000)]).paired, 1)
})

test('charts and the report agree on break boundaries without counting a real zero as absent', () => {
  const data = [sample(40, 0), sample(41, 3500), sample(42, 7001), sample(44, 11001),
    sample(45, 11001), sample(46, 10999)]
  const report = assess(data)
  assert.equal(report.paired, 6)
  assert.equal(report.longest, 4000)
  assert.deepEqual(report.breaks.map(b => b.reason),
    ['Long interval', 'Sequence break', 'Clock repeated or reversed', 'Clock repeated or reversed'])
  const lines = segments(data, 'pressure', (_, i) => i, v => v)
  assert.equal(lines.length, 5)
  assert.equal(lines[0].path, 'M0 0L1 0')
  const csv = breakCsv(report, 'device')
  assert.match(csv, /"device",41,42,"1970-01-01T00:00:03.500Z","1970-01-01T00:00:07.001Z",3501,"Long interval"/)
  assert.match(csv, /,-2,"Clock repeated or reversed"/)
})
