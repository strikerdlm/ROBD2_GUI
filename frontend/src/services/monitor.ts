import type { BenchCheck, EventKind, Marker, Monitor, Readback, Reference, Sample, Snapshot, StartDetails, TaskRun } from '../types'
import { api, bridge, saveDemo } from './api'
import { demoReply, simulate } from './simulator'

const empty: Snapshot = {
  port: null, link: null, error: null, errors: 0, age: null, recording: null, samples: [], backupFailed: false, language: null, readback: null, check: null,
}

function demo(): Monitor {
  const now = Date.now()
  return {
    ...empty, source: 'demo', online: true, busy: false, age: 0,
    samples: Array.from({ length: 301 }, (_, i) => simulate(i + 1, now - (300 - i) * 2000)),
  }
}

let current: Monitor = bridge
  ? { ...empty, source: 'device', online: false, busy: false }
  : demo()
const subscribers = new Set<() => void>()
let timer: number
let expiry: number | undefined
let revision = 0
let syncing = false
let demoBuffer: Sample[] = []
const pendingMarks = new Set<Promise<unknown>>()

function update(state: Partial<Monitor>) {
  current = { ...current, ...state }
  subscribers.forEach(notify => notify())
}

export function getMonitor() {
  return current
}

export function subscribe(notify: () => void) {
  subscribers.add(notify)
  if (subscribers.size === 1) {
    void refresh()
    timer = window.setInterval(tick, 1000)
  }
  return () => {
    subscribers.delete(notify)
    if (!subscribers.size) clearInterval(timer)
  }
}

function tick() {
  if (current.source === 'device') {
    void refresh()
    return
  }
  const last = current.samples.at(-1)
  const now = Date.now()
  if (!last || now - last.ts < 1950 || current.busy) return
  const sample = simulate(last.seq + 1, now)
  const { recording } = current
  if (recording) demoBuffer.push(sample)
  update({
    samples: [...current.samples.slice(-900), sample],
    recording: recording && { ...recording, count: demoBuffer.length },
  })
}

async function refresh(force = false) {
  if (!bridge || current.source === 'demo' || (!force && (syncing || current.busy))) return
  const version = revision
  const requested = performance.now()
  syncing = true
  try {
    const { link, samples, readback } = current
    const state = await api<Snapshot>('state?link=' + (link ?? '') + '&after=' + (samples.at(-1)?.seq ?? 0))
    if (version !== revision) return
    clearTimeout(expiry)
    if (link && !state.link) {
      // The service restarted. Never switch a device view to synthetic data.
      update({ ...empty, online: true, error: 'link_changed' })
      return
    }
    const buffer = state.link !== link ? state.samples : state.samples.length
      ? [...samples, ...state.samples].slice(-901)
      : samples
    // The next status request can stall for longer than the five-second
    // freshness limit. Expire the reading independently of that request.
    // Count the full round trip so a delayed response cannot revive stale data.
    let age = state.age
    if (state.port && age != null) {
      age += (performance.now() - requested) / 1000
      if (age <= 5) {
        expiry = window.setTimeout(() => {
          if (current.port && current.link === state.link) update({ age: null })
        }, Math.ceil((5 - age) * 1000))
      }
    }
    // A read or confirmation can finish while this older status poll is pending.
    if (state.link === link && !state.recording && current.readback !== readback)
      state.readback = current.readback
    update({ ...state, age, online: true, samples: buffer })
  } catch {
    if (version === revision) update({ online: false, error: 'bridge_offline' })
  } finally {
    if (version === revision) syncing = false
  }
}

// Invalidate slow status reads when changing connections or sessions. An
// action is never automatically replayed after a timeout.
async function action<T>(operation: () => Promise<T>) {
  if (current.busy) throw Error('busy')
  revision++
  update({ busy: true })
  try {
    return await operation()
  } finally {
    await refresh(true)
    update({ busy: false })
  }
}

export function startDemo() {
  if (current.recording || current.port || current.busy) throw Error('busy')
  revision++
  update(demo())
}

export function connect(port: string) {
  return action(async () => {
    if (current.recording) throw Error('already_recording')
    update({ ...empty, source: 'device' })
    await api('connect', { port })
  })
}

export function disconnect() {
  return action(async () => {
    if (current.recording) throw Error('already_recording')
    if (current.source === 'demo') update({ ...empty, source: 'device', online: !bridge })
    else await api('disconnect', { link: current.link })
  })
}

export function startRecording(name: string, details: StartDetails, streams: string[] = []) {
  return action(async () => {
    if (current.recording) throw Error('already_recording')
    const { selectedPlan, conditions, readId, sensors, ...metadata } = details
    if (current.source === 'device') {
      await api('sessions', { link: current.link, name, metadata, streams, consent: streams.length > 0,
        selectedPlan, conditions, readId, sensors })
      return
    }
    const sample = current.samples.at(-1)!
    demoBuffer = [sample]
    update({ recording: {
      id: 'demo-' + crypto.getRandomValues(new Uint32Array(4)).join('-'), name, started: sample.ts, ended: null,
      details: { ...metadata, capture: { plan: selectedPlan ?? null, conditions: conditions ?? null, capturedAt: Date.now() } },
      count: 1, source: 'demo', port: null, status: 'recording', markers: [],
    } })
  })
}

export function stopRecording() {
  return action(async () => {
    const { recording } = current
    if (!recording) throw Error('session_changed')
    if (recording.source === 'device') {
      // A stop must not overtake an event already submitted in this tab.
      await Promise.allSettled([...pendingMarks])
      await api('sessions/' + recording.id + '/stop', {})
      return
    }
    await saveDemo({ ...recording, ended: Date.now(), status: 'complete', samples: demoBuffer })
    demoBuffer = []
    update({ recording: null })
  })
}

export async function mark(label: string, kind: EventKind = 'live', pressedAt = Date.now()) {
  const { recording } = current
  if (!recording) throw Error('session_changed')
  if (current.busy) throw Error('busy')
  if (recording.source === 'device') {
    // Keep the next shortcut available while the previous request is in
    // flight. Every press carries its original UTC timestamp and session id.
    const request = api('sessions/' + recording.id + '/markers', { label, kind, pressedAt })
    pendingMarks.add(request)
    try { await request }
    finally {
      pendingMarks.delete(request)
      void refresh()
    }
  } else {
    const receivedAt = Date.now()
    const valid = pressedAt >= recording.started && pressedAt <= receivedAt && receivedAt - pressedAt <= 5000
    const ts = valid ? pressedAt : receivedAt
    let index = demoBuffer.length - 1
    while (index > 0 && demoBuffer[index].ts > ts) index--
    const sample = demoBuffer[index]
    const marker: Marker = { ts, seq: sample.seq, label, kind, pressedAt, receivedAt, sampleAt: sample.ts,
      timing: valid && ts >= sample.ts && ts - sample.ts <= 3500 ? 'press' : 'uncertain' }
    update({ recording: { ...recording, markers: [...recording.markers, marker] } })
  }
}

export function saveTask(id: string, run: TaskRun) {
  return action(async () => {
    const { recording } = current
    if (!recording || recording.id !== id) throw Error('session_changed')
    if (recording.source === 'device') {
      await api('sessions/' + id + '/tasks', run)
      return
    }
    const tasks = recording.details?.tasks ?? []
    if (tasks.length >= 40) throw Error('task_limit')
    update({ recording: { ...recording, details: { ...recording.details, tasks: [...tasks, run] } } })
  })
}

export function query(command: string) {
  return action(async () => current.source === 'demo'
    ? demoReply(current.samples.at(-1)!, command)
    : api<string>('query', { link: current.link, command }))
}

// Keep the comparison, worksheet and recording form on the same recorder ticket.
export function rememberReadback(link: string, readback: Readback) {
  if (current.link === link && !current.recording) update({ readback })
}

export function checkDevice() {
  return action(async (): Promise<BenchCheck> => {
    if (current.recording) throw Error('already_recording')
    if (current.source === 'device') return api<BenchCheck>('bench-check', { link: current.link })
    const commands = ['GET INFO', 'GET STATUS', 'GET O2 STATUS'] as const
    return {
      ts: Date.now(), port: null,
      readings: commands.map(command => ({
        command, reply: demoReply(current.samples.at(-1)!, command), elapsedMs: null, error: null,
      })),
    }
  })
}

export function captureReference(pure: boolean) {
  return action(async () => current.source === 'demo'
    ? { ts: Date.now(), o2: pure ? 99.81 : 20.94, voltage: pure ? 3.74 : .78 }
    : api<Reference>('reference', { link: current.link }))
}
