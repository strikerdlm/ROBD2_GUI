import assert from 'node:assert/strict'
import test from 'node:test'
import { channel, extent, geometry } from '../src/charts/replay.ts'
import { example } from '../src/services/examples.ts'
import { flightTrack, labTrack, trackValue } from '../src/services/external.ts'
import { difference, profile } from '../src/services/programs.ts'
import { floorIndex, patterns, phases, pointAt, researchDataset, timeline } from '../src/services/review.ts'
import { checkUpdates, newer } from '../src/services/updates.ts'

test('shared cursor, marker alignment, real phase boundaries and probe loss in the example pair', () => {
  const a = timeline(example())
  const b = timeline(example(true))
  assert.equal(a.end, 600000)
  assert.equal(a.annotations[0].at, 284000)
  assert.equal(a.annotations[0].at - b.annotations[0].at, -22000)
  assert.deepEqual(phases(a).map(s => [s.start, s.count, s.paired]),
    [[0, 98, 98], [196000, 116, 104], [428000, 87, 87]])
  assert.deepEqual(patterns(a.samples), { repeated: 0, missing: 12, longest: 12 })
  assert.equal(pointAt(a, 284000).altitude, 12500)
  assert.equal(pointAt(b, 306000).altitude, 11750)
  assert.equal(pointAt(a, 389999).seq, 195)
  assert.equal(pointAt(a, 390000).pulse, null)
  assert.equal(pointAt(a, 413999).spo2, null)
  assert.equal(pointAt(a, 414000).seq, 208)
  assert.equal(pointAt(b, b.end + 1), undefined)
  assert.equal(pointAt(a, -1), undefined)
  const serie = channel(a, 'pulse')
  const shape = geometry(serie, a.end, extent([serie], a.end).y)
  assert.equal(shape.paths.length, 2)
  assert.deepEqual(shape.gaps, [{ x: 780, width: 48 }])
  assert.equal(floorIndex([0, 1, 1, 4], 1), 2)
})

test('clock reversal, a long gap, missing sequence, and simulator targets never get smoothed together', () => {
  const session = example()
  const samples = session.samples.slice(0, 6).map((s, i) => ({ ...s, program: 99, target: i + 1, elapsed: 0 }))
  samples[3].ts = samples[2].ts - 1000
  samples[5].seq += 1
  const line = timeline({ ...session, samples, markers: [{ ts: samples[3].ts, seq: 4, label: 'A' }] })
  assert.equal(line.clockReset, true)
  assert.equal(line.annotations[0].at, 6000)
  assert.deepEqual(line.times, [0, 2000, 4000, 6000, 11000, 13000])
  assert.equal(pointAt(line, 10000), undefined)
  assert.equal(phases(line).length, 4)
  assert.equal(geometry(channel(line, 'altitude'), line.end, v => v).paths.length, 4)
  assert.equal(line.events.filter(e => e.kind === 'gap').length, 3)
})

test('rendering keeps single observations, missing edges and real extrema after decimation', () => {
  const values = Array(300000).fill(2)
  values[0] = null
  values[100] = -2
  values[124] = 40
  values[299999] = null
  const series = { times: values.map((_, i) => i), shift: 0, values, broken: () => false }
  const { lo, hi, y } = extent([series], values.length)
  assert.deepEqual([lo, hi], [-2, 40])
  const { paths, gaps } = geometry(series, values.length, y)
  assert.equal(gaps.length, 2)
  assert.match(paths[0].line, / 85\.00L.* 15\.00/)
  assert.ok(paths[0].line.split('L').length <= 4800)
  const single = { ...series, times: [0], values: [1] }
  assert.equal(geometry(single, 0, extent([single], 0).y).paths[0].lastY, 50)
  assert.equal(geometry({ ...single, shift: 1 }, 0, y).paths.length, 0)
})

test('flight logs enforce named units and strictly increasing elapsed seconds, keeping quoted events', () => {
  const log = flightTrack('\ufefftime_s,altitude_ft,event\r\n0,10,"Cue, ""A"""\r\n1,,\r\n2,150,End\r\n')
  assert.deepEqual(log.values, [10, null, 150])
  assert.deepEqual(log.events, [{ at: 0, label: 'Cue, "A"' }, { at: 2000, label: 'End' }])
  assert.equal(trackValue(log, 1200), null)
  assert.equal(trackValue(log, 6000), null)
  for (const text of [
    'time,altitude_ft\n1,10', 'time_s,altitude_ft\n0,1\n0,2', 'time_s,altitude_ft\n1,10\n0,11',
    'time_s,altitude_ft\n1,NaN', 'time_s,altitude_ft\n1,', 'time_s,altitude_ft\n,1',
    'time_s,altitude_ft\n-1,100', 'time_s,altitude_ft\n0,1,2', 'time_s,altitude_ft\n0,"100',
    'time_s,altitude_ft,altitude_ft\n0,100,200',
  ]) assert.throws(() => flightTrack(text), /invalid_csv/)
})

test('LSL overlays respect corrected time, string markers, dropouts and local clock faults', () => {
  const points = [[1001, [10, 'Cue'], 1, .1], [1011, [20, 'End'], 1.01, .1]]
  const track = labTrack(points, 0, 'EEG', 1000, 100)
  assert.equal(trackValue(track, 0), null)
  assert.equal(trackValue(track, 1), 10)
  assert.equal(trackValue(track, 41), 20)
  assert.equal(trackValue(track, 42), null)
  assert.deepEqual(labTrack(points, 1, 'Markers', 1000, 0).events[1], { at: 11, label: 'End' })
  assert.throws(() => labTrack(points.reverse(), 1, 'Markers', 1000, 0), /clock_reset/)
})

test('reduced research JSON excludes raw data, absolute recording time, names, notes and port', () => {
  const row = example()
  row.name = 'PRIVATE NAME'
  row.markers[0].label = 'PRIVATE MARKER'
  row.port = 'PRIVATE PORT'
  row.samples[0].raw = 'PRIVATE REPLY'
  row.details = { subject: 'S001', study: 'ABC', tags: 'lab', notes: 'PRIVATE NOTES', check: { port: 'PRIVATE ID' } }
  const safe = researchDataset([row, example(true)], false)
  assert.equal(safe.schema, 'robd2.research/1')
  assert.doesNotMatch(JSON.stringify(safe), /PRIVATE|deviceTime|started|raw|2026-01-01T10/)
  assert.equal(safe.sessions[0].markers[0].time_s, 284)
  assert.equal(safe.sessions[0].samples[1].time_s, 2)
  assert.equal(safe.sessions[0].subject, 'S001')
  assert.equal(safe.sessions[1].source, 'demo')
  assert.equal(safe.sessions[0].paired, 289)
  const full = researchDataset([row], true).sessions[0]
  assert.equal(full.samples[0].raw, 'PRIVATE REPLY')
  assert.equal(full.markers[0].label, 'PRIVATE MARKER')
  assert.equal(full.details.notes, 'PRIVATE NOTES')
})

test('program profile handles holds, climbs, descents, units and extra steps', () => {
  const plan = { slot: 1, name: 'A', units: 'min', steps: [
    { mode: 'CHG', altitude: 1000, value: 500 },
    { mode: 'HLD', altitude: 1000, value: 3 },
    { mode: 'CHG', altitude: 500, value: 500 },
  ] }
  assert.equal(profile(plan).seconds, 360)
  const seconds = { ...plan, units: 's' }
  assert.equal(profile(seconds).seconds, 6)
  assert.deepEqual(difference(seconds, plan), [1, 2, 3])
  assert.deepEqual(difference(plan, { ...plan, steps: plan.steps.slice(0, -1) }), [3])
  assert.deepEqual(difference(plan, plan), [])
})

test('updates compare numeric tags and query only the fixed public repository without client data', async t => {
  assert.ok(newer('v4.0.0', '4.0.0-preview.2'))
  assert.ok(newer('4.0.0-preview.10', '4.0.0-preview.9'))
  for (const tag of ['v4.0.0-rc.1', '../v6.0.0', 'v4.0.0-preview.2', 'v3.10.0', 'https://example.org/'])
    assert.equal(newer(tag, '4.0.0'), false)
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/strikerdlm/ROBD2_GUI/releases?per_page=30')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.equal(options.redirect, 'error')
    assert.equal(options.body, undefined)
    return { ok: true, json: async () => [
      { tag_name: 'v9.9.9', draft: true }, { tag_name: 'v4.0.0' }, { tag_name: 'v4.1.0-preview.2', prerelease: true },
    ] }
  })
  assert.equal(await checkUpdates(), 'v4.1.0-preview.2')
})
