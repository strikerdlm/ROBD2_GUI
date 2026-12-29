import assert from 'node:assert/strict'
import test from 'node:test'
import {
  alignSteps, difference, displayed, examplePlan, forgetVersion, hardwarePlan, issues, legacyModes, library, loadDraft,
  parsePlan, profile, rateForDuration, saveVersion, verification,
} from '../src/services/programs.ts'
import { balancedTargets, estimateSteps, eventIntervals, markerCsv, taskSummary } from '../src/services/training.ts'
import { compareContext, historyCsv, sameSeries, summarize } from '../src/services/history.ts'
import { researchDataset } from '../src/services/review.ts'
import { startDetails } from '../src/services/capture.ts'

const minutes = {
  name: 'TEST', slot: 2, mode: 'HRT', units: 'min',
  steps: [{ mode: 'HLD', value: 1, altitude: 0 }, { mode: 'CHG', altitude: 600, value: 600 }],
}
const seconds = { ...minutes, units: 's', steps: [
  { mode: 'HLD', value: 60, altitude: 0, cue: 'task' }, { mode: 'CHG', altitude: 600, value: 10 },
] }
const readback = {
  ...minutes, id: 'a', identity: '6202-1,1.00-XX,ID', complete: true, frames: [], ts: 1, started: 0,
  evidence: { mode: 'HRT', panel: { hold: 's', rate: 's' }, wire: { hold: 'min', rate: 'min' },
    reference: 'Bench 1', confirmedAt: 1 },
}

test('equivalent minutes and seconds keep physical timing and compare independently of cues', () => {
  const legacy = parsePlan(seconds)
  assert.equal(profile(legacy).seconds, 120)
  assert.deepEqual(profile(legacy).points, profile(minutes).points)
  assert.deepEqual(difference(legacy, minutes), [])
  assert.equal(legacy.steps[1].value, 600)
  assert.equal(displayed(legacy.steps[1], legacy), 10)
  assert.equal(legacy.steps[0].cue, 'task')
  assert.equal(verification(legacy, readback), 'Equivalent steps')
  const changed = { ...legacy, display: { hold: 'min', rate: 's' } }
  assert.deepEqual(changed.steps.map(s => displayed(s, changed)), [1, 10])
  assert.equal(profile(changed).seconds, 120)
  assert.equal(verification(changed, readback), 'Equivalent steps')
  const wrong = { ...readback, evidence: { ...readback.evidence, wire: { hold: 's', rate: 'min' } } }
  assert.equal(verification(legacy, wrong), 'Different')
  assert.equal(profile(hardwarePlan(wrong)).seconds, 61)
  assert.equal(verification(legacy, { ...readback, evidence: { ...readback.evidence, mode: 'unknown' } }), 'Mode unconfirmed')
  assert.deepEqual(readback.steps, minutes.steps)
})

test('missing evidence, incomplete reads, mismatched slots and unsupported precision never certify a program', () => {
  for (const change of [{ slot: 20 }, { complete: false }, { identity: 'OK' }, { evidence: null },
    { steps: [] }, { error: 'requires_idle' }, { name: 'ABCDEFGHIJK' }, { simulated: true },
    { evidence: { ...readback.evidence, mode: 'OSFT' } }])
    assert.equal(verification(seconds, { ...readback, ...change }), 'Unverified')
  assert.equal(verification(seconds, { ...readback, steps: readback.steps.slice(0, 1) }), 'Different')
  assert.equal(verification(seconds, { ...readback, name: 'OTHER' }), 'Different')
  const partialMinute = parsePlan({ ...seconds, display: { hold: 'min', rate: 'min' },
    steps: [{ ...seconds.steps[0], value: 55 }] })
  assert.equal(issues(partialMinute)[0].reason, 'Fractional panel value')
  assert.equal(verification(partialMinute, readback), 'Unverified')
  assert.equal(legacyModes('6202, 1.00-03, ID'), true)
  assert.equal(legacyModes('6202-1,1.00-03,ID'), false)
  assert.equal(legacyModes('6202,1.00-03,'), false)
  assert.equal(legacyModes('6202,2.00-03,ID'), false)
})

test('insertion, deletion and replacement keep all following rows aligned', () => {
  const a = examplePlan()
  const b = structuredClone(a)
  b.steps.splice(2, 0, { mode: 'HLD', altitude: 600, value: 32 })
  b.steps[5].value += 1
  assert.deepEqual(alignSteps(a, b).filter(row => !row.equal), [
    { left: null, right: 2, equal: false }, { left: 4, right: 5, equal: false },
  ])
  assert.deepEqual(alignSteps(b, a).at(-1), { left: 6, right: 5, equal: true })
  assert.equal(issues(a).find(f => f.reason === 'Direct jump').index, 3)
  assert.equal(profile(a).seconds, 480)
  assert.equal(profile({ ...minutes, steps: minutes.steps.slice(1) }).seconds, 60)
  assert.equal(rateForDuration(-600, 30, { hold: 'min', rate: 's' }), 1200)
  assert.equal(rateForDuration(600, 7, { hold: 'min', rate: 's' }), null)
  assert.equal(rateForDuration(600, 0, { hold: 's', rate: 'min' }), null)
})

test('import rejects unsafe values and strips invented evidence, allowing 98 actual steps', () => {
  const full = { ...minutes, steps: Array.from({ length: 98 }, () => minutes.steps[0]) }
  assert.equal(parsePlan({ ...full, evidence: {} }).evidence, undefined)
  for (const change of [{ slot: 0 }, { slot: 99 }, { mode: 'constructor' }, { title: 2 }, { example: 'false' },
    { units: 'ms' }, { name: '' }, { steps: [] }, { revisionNo: -1 }, { steps: [...full.steps, minutes.steps[0]] }])
    assert.throws(() => parsePlan({ ...full, ...change }), /invalid_program/)
  for (const item of [{ altitude: 34001 }, { altitude: -1 }, { mode: 'END' }, { value: 0 },
    { value: 61 }, { cue: '__proto__' }, { value: 0.001 }, { value: '1' }])
    assert.throws(() => parsePlan({ ...full, steps: [{ ...minutes.steps[0], ...item }] }), /invalid_program/)
})

test('local versions are separate snapshots and examples stay out of drafts', () => {
  globalThis.localStorage = { setItem(k, v) { this[k] = v }, getItem(k) { return this[k] ?? null }, removeItem(k) { delete this[k] } }
  try {
    const original = saveVersion(seconds)
    const second = saveVersion({ ...original, name: 'CHANGED' })
    assert.equal(second.revisionNo, 2)
    original.name = 'MUTATED'
    assert.equal(library().find(v => v.plan.revisionNo === 1).plan.name, 'TEST')
    assert.throws(() => saveVersion(examplePlan()), /invalid_program/)
    const source = saveVersion(hardwarePlan(readback), readback)
    assert.equal(source.revisionNo, 3)
    const archived = library().find(v => v.original)
    assert.deepEqual(archived.original, readback)
    forgetVersion(archived.id)
    assert.equal(library().length, 2)
    assert.equal(saveVersion(seconds).revisionNo, 4)
    globalThis.localStorage['program-3'] = JSON.stringify(examplePlan())
    assert.equal(loadDraft(3).invalid, true)
    globalThis.localStorage['program-2'] = JSON.stringify(seconds)
    assert.deepEqual(loadDraft(2).plan, parsePlan(seconds))
  } finally { delete globalThis.localStorage }
})

test('start form preserves explicit conditions and maps a channel in submitted stream order', () => {
  const data = new FormData()
  assert.equal(startDetails(data).conditions, undefined)
  data.set('plan', JSON.stringify(seconds))
  data.set('station', '924.6')
  data.set('elevation', '0')
  assert.throws(() => startDetails(data), /pressure_missing/)
  data.set('pressureAt', '2020-01-01T08:00')
  data.set('pressureSource', 'Barometer')
  data.set('pilotTest', 'on')
  data.set('role-streamB', '0')
  data.set('channel-streamB', '2')
  data.append('streams', 'streamA')
  data.append('streams', 'streamB')
  const result = startDetails(data)
  assert.deepEqual(result.sensors, [{ stream: 1, channel: 1, role: 'etco2', unit: 'mmHg' }])
  assert.equal(result.conditions.elevation, 0)
  assert.equal(result.conditions.pressure, 924.6)
  assert.equal(result.conditions.pilotTest, true)
  assert.deepEqual(result.selectedPlan, parsePlan(seconds))
})

const samples = Array.from({ length: 60 }, (_, i) => ({
  ts: 1000 + i * 2000, seq: 1 + i, target: i < 30 ? 0 : 600, program: 2, elapsed: i % 30 * 2,
  remaining: 60 - i % 30 * 2, spo2: 99, pulse: 62, raw: 'PRIVATE DATA',
}))
const capture = { plan: parsePlan(seconds), readback, capturedAt: 1000 }
const mark = (kind, ts) => ({ kind, label: 'PRIVATE', seq: Math.ceil(ts / 2000), ts, timing: 'press' })
const events = [mark('cue', 31000), mark('observation', 48000), mark('prompt', 52000),
  mark('prompted', 57000), mark('action', 64000), mark('verified', 67000)]

test('step estimates stop across gaps, mid-step starts, ambiguous repeats, skipped transitions and manual changes', () => {
  const estimate = (rows, markers = []) => estimateSteps(rows, capture, markers).at(-1)
  assert.equal(estimate(samples).index, 1)
  assert.equal(estimate(samples.slice(2)).index, null)
  assert.equal(estimate([samples[0], ...samples.slice(2)]).index, null)
  assert.equal(estimate(samples, [mark('override', 12000)]).reason, 'Manual override')
  assert.equal(estimate([{ ...samples[0], program: 99 }]).reason, 'Simulator tracking')
  assert.equal(estimate([{ ...samples[0], program: 3 }]).reason, 'Program mismatch')
  assert.equal(estimate([{ ...samples[0], target: 600 }]).reason, 'Step mismatch')
  assert.equal(estimate([{ ...samples[0], remaining: 8 }]).reason, 'Step mismatch')
  assert.equal(estimateSteps(samples, { ...capture, readback: null }, []).at(-1).index, null)
  const repeated = structuredClone(capture)
  repeated.plan.steps.push(repeated.plan.steps[0])
  repeated.readback.steps.push(repeated.readback.steps[0])
  assert.equal(estimateSteps(samples, repeated, [])[0].reason, 'Ambiguous target')
})

test('reported and observed events stay distinct and unknown times are never filled in', () => {
  assert.deepEqual(eventIntervals(events, samples),
    { report: 'prompted', cueToReportMs: 26000, reportToActionMs: 7000, actionToVerificationMs: 3000 })
  const changed = [...events.slice(0, 3), mark('recognition', 57000), ...events.slice(4)]
  assert.equal(eventIntervals(changed, samples).report, 'ambiguous')
  assert.equal(eventIntervals(changed, samples).cueToReportMs, null)
  assert.equal(eventIntervals([events[0], mark('response', 40000)], samples).report, 'missing')
  assert.equal(eventIntervals(events.slice(1), samples).cueToReportMs, null)
  assert.equal(eventIntervals(events, samples.filter(s => s.seq !== 20)).cueToReportMs, null)
  assert.equal(eventIntervals([events[0], { ...events[3], timing: 'uncertain' }], samples).cueToReportMs, null)
  assert.equal(eventIntervals([mark('recognition', 10000), mark('cue', 11000), mark('action', 14000)], samples).reportToActionMs, null)
  assert.match(markerCsv({ markers: events, source: 'device' }), /pressed_utc.*received_utc.*sample_utc/)
})

const task = { version: 'arrows-1', input: 'keys', phase: 'baseline', started: 3000, ended: 11000,
  trials: balancedTargets().map((target, i) => ({ target, response: i === 1 ? null : i === 2
    ? target === 'left' ? 'right' : 'left' : target, ms: i === 1 ? null : 200 + i * 10 })) }

test('balanced task uses correct responses only for its median and reports omissions separately', () => {
  assert.equal(task.trials.filter(t => t.target === 'right').length, 6)
  assert.deepEqual(taskSummary(task), { total: 12, correct: 10, missed: 1, medianMs: 265 })
  assert.equal(taskSummary({ ...task, trials: task.trials.map(t => ({ ...t, response: null, ms: null })) }).medianMs, null)
})

test('history compares like sources and codes, flags context drift, and excludes free text from summaries', () => {
  const conditions = { workload: 'PRIVATE', task: 'A', baseline: 'PRIVATE', protocol: 'R2', pressure: 957,
    pressureSource: 'PRIVATE', pressureAt: 950, elevation: 1220, pilotTest: true }
  const a = { source: 'device', started: 1000, status: 'complete', samples, markers: events,
    details: { study: 'A', subject: 'C01', capture: { ...capture, conditions }, tasks: [task],
      reflection: { symptoms: ['PRIVATE', 'B'] } } }
  const b = structuredClone(a)
  b.details.capture.conditions.pressure = 955
  b.details.capture.conditions.workload = 'B'
  b.started += 1000000
  assert.equal(sameSeries([a, b]), true)
  assert.equal(sameSeries([a, { ...b, source: 'demo' }]), false)
  assert.equal(sameSeries([a, { ...b, details: { subject: 'C02' } }]), false)
  assert.equal(sameSeries([{ details: {} }, { details: {} }]), false)
  const rows = [a,b].map(summarize)
  assert.deepEqual(compareContext(...rows), ['Check task inputs and order', 'Task or workload changed', 'Site or pressure changed'])
  assert.doesNotMatch(historyCsv(rows), /PRIVATE|C01/)
  const reduced = researchDataset([a], false)
  assert.equal(reduced.sessions[0].tasks[0].medianMs, 265)
  assert.doesNotMatch(JSON.stringify(reduced), /PRIVATE|pressedAt|trials|reflection|readback/)
  assert.match(JSON.stringify(researchDataset([a], true)), /PRIVATE/)
})
