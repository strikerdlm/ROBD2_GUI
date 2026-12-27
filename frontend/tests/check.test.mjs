import assert from 'node:assert/strict'
import test from 'node:test'
import { checkReport, interpretation } from '../src/services/check.ts'

test('readiness and supply flags have opposite polarities', () => {
  const flag = (command, reply, error = null) => interpretation({ command, reply, error })
  assert.equal(flag('GET STATUS', '0').label, 'Ready')
  assert.equal(flag('GET STATUS', '1').label, 'Not ready')
  assert.equal(flag('GET O2 STATUS', '0').label, 'Low pressure')
  assert.equal(flag('GET O2 STATUS', '1').label, 'Pressure OK')
  for (const command of ['GET STATUS', 'GET O2 STATUS']) {
    for (const reply of ['', null, '1.0', '00', '2', 'ERR98', 'OK']) {
      assert.equal(flag(command, reply).tone, 'unknown')
    }
    assert.equal(flag(command, '1', 'ERR12').tone, 'unknown')
  }
})

test('bench reports retain source, error and raw reply without inventing device timing', () => {
  const json = JSON.parse(checkReport({ ts: 0, port: null, readings: [
    { command: 'GET INFO', reply: 'SIMULATOR', error: null, elapsedMs: null },
    { command: 'GET STATUS', reply: null, error: 'ERR12', elapsedMs: null },
  ] }))
  assert.equal(json.source, 'demo')
  assert.equal(json.capturedUTC, '1970-01-01T00:00:00.000Z')
  assert.equal(json.readings[0].reply, 'SIMULATOR')
  assert.equal(json.readings[0].elapsedMs, null)
  assert.equal(json.readings[1].error, 'ERR12')
  assert.equal(json.readings[1].interpretation, 'Unavailable')
})
