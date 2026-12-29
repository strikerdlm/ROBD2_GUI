import type { Cue, Plan, ProgramMode, Readback, Step, Units } from '../types/index.ts'

export const stepLimit = 98
export const planLimit = 34000
export const cues: Record<Cue, string> = {
  baseline: 'Baseline', task: 'Task cue', call: 'Callout', observe: 'Observation', review: 'Debrief',
}
export const modes: Record<ProgramMode, string> = {
  unknown: 'Mode unconfirmed', HRT: 'Hypoxia recognition training',
  FSHT: 'Flight simulator hypoxia training', OSFT: 'Oxygen system failure training',
}

export function blank(slot: number): Plan {
  return { slot, name: '', mode: 'unknown', units: 's', rateUnits: 'min',
    display: { hold: 'min', rate: 'min' }, steps: [] }
}

export function examplePlan(): Plan {
  return {
    ...blank(3), name: 'DEMO03', example: true, mode: 'HRT', display: { hold: 's', rate: 'min' },
    steps: [
      { mode: 'HLD', altitude: 0, value: 60, cue: 'baseline' },
      { mode: 'CHG', altitude: 600, value: 600 },
      { mode: 'HLD', altitude: 600, value: 60, cue: 'task' },
      { mode: 'HLD', altitude: 1200, value: 120, cue: 'call' },
      { mode: 'CHG', altitude: 0, value: 600 },
      { mode: 'HLD', altitude: 0, value: 60, cue: 'review' },
    ],
  }
}

export function displayUnits(plan: Plan): Units {
  return plan.display ?? { hold: plan.units, rate: plan.rateUnits ?? plan.units }
}

export function unit(mode: Step['mode'], units: Units) {
  return mode === 'HLD' ? units.hold : 'ft/' + units.rate
}

export function factor(mode: Step['mode'], units: Units) {
  return (mode === 'HLD' ? units.hold === 'min' : units.rate === 's') ? 60 : 1
}

export function physical(step: Step, plan: Plan) {
  return step.value * factor(step.mode, { hold: plan.units, rate: plan.rateUnits ?? plan.units })
}

export function displayed(step: Step, plan: Plan) {
  return physical(step, plan) / factor(step.mode, displayUnits(plan))
}

function supported(step: Step, plan: Plan) {
  const value = physical(step, plan)
  return Number.isInteger(step.altitude) && step.altitude >= 0 && step.altitude <= planLimit &&
    Number.isInteger(value) && value >= 1 && value <= (step.mode === 'HLD' ? 3600 : 60000)
}

// A change of presentation never modifies the underlying physical quantity.
// Rebuild from a field allowlist. Imported files cannot set readback evidence.
export function parsePlan(raw: unknown, allowEmpty = false): Plan {
  const invalid = () => { throw Error('invalid_program') }
  if (!raw || typeof raw !== 'object') return invalid()
  const input = raw as Plan
  const validUnit = (u: unknown) => u === 's' || u === 'min'
  if (typeof input.name !== 'string' || input.name.length > 11 || (!allowEmpty && !input.name.trim()) ||
    (input.title != null && (typeof input.title !== 'string' || input.title.length > 80)) ||
    !Number.isInteger(input.slot) || input.slot < 1 || input.slot > 20 || !validUnit(input.units) ||
    (input.rateUnits != null && !validUnit(input.rateUnits)) ||
    (input.display != null && (!validUnit(input.display.hold) || !validUnit(input.display.rate))) ||
    (input.example != null && typeof input.example !== 'boolean') ||
    (input.mode != null && (typeof input.mode !== 'string' || !Object.hasOwn(modes, input.mode))) ||
    !Array.isArray(input.steps) || (!allowEmpty && !input.steps.length) || input.steps.length > stepLimit)
    return invalid()
  const { hold, rate } = displayUnits(input)
  const result: Plan = {
    ...blank(input.slot), name: input.name.trim(), title: input.title?.trim() || '',
    display: { hold, rate }, mode: input.mode ?? 'unknown',
    ...(input.example === true && { example: true }),
  }
  if (input.revisionNo != null) {
    if (!Number.isInteger(input.revisionNo) || input.revisionNo < 1 || input.revisionNo > 1e9) return invalid()
    result.revisionNo = input.revisionNo
  }
  result.steps = input.steps.map(s => {
    if (!s || !['CHG', 'HLD'].includes(s.mode) || typeof s.value !== 'number' || !supported(s, input) ||
      (s.cue != null && (typeof s.cue !== 'string' || !Object.hasOwn(cues, s.cue)))) return invalid()
    return { mode: s.mode, altitude: s.altitude, value: physical(s, input), ...(s.cue && { cue: s.cue }) }
  })
  return result
}

export function loadDraft(slot: number) {
  let raw: string | null = null
  try {
    raw = localStorage.getItem('program-' + slot)
    const plan = raw == null ? blank(slot) : parsePlan(JSON.parse(raw), true)
    if (plan.slot !== slot || plan.example) throw Error()
    return { plan, invalid: false, raw }
  } catch {
    return { plan: blank(slot), invalid: true, raw }
  }
}

export function readDraft(slot: number) {
  return loadDraft(slot).plan
}

export function drafts() {
  return Array.from({ length: 20 }, (_, i) => readDraft(i + 1)).filter(p => p.steps.length && p.name)
}

// A version is a copy with its own id. Restoring a version never edits that copy.
export interface LibraryItem { id: string; savedAt: number; plan: Plan; original?: Readback }
const libraryPrefix = 'robd-studio-version-'

export function library(): LibraryItem[] {
  const versions: LibraryItem[] = []
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(libraryPrefix)) continue
    try {
      const { savedAt, plan, original } = JSON.parse(localStorage.getItem(key)!)
      const copy = parsePlan(plan)
      if (copy.example || !Number.isSafeInteger(savedAt) || savedAt <= 0 || savedAt >= 8.64e15) continue
      // An archived read is local history only. Session capture accepts
      // evidence exclusively by a current, link-scoped recorder ticket.
      const archived = original && !original.simulated && original.slot === copy.slot &&
        Array.isArray(original.frames) && Number.isSafeInteger(original.ts) && original.ts > 0 &&
        original.ts < 8.64e15 && Number.isSafeInteger(original.evidence?.confirmedAt) &&
        original.evidence.confirmedAt > 0 && original.evidence.confirmedAt < 8.64e15 &&
        typeof original.evidence.reference === 'string' && hardwarePlan(original)
      versions.push({ id: key, savedAt, plan: copy, ...(archived && { original }) })
    } catch { /* Ignore an unreadable entry without deleting it. */ }
  }
  return versions.sort((a, b) => b.savedAt - a.savedAt)
}

export function forgetVersion(id: string) {
  if (id.startsWith(libraryPrefix)) localStorage.removeItem(id)
}

export function saveVersion(plan: Plan, original?: Readback) {
  const valid = parsePlan(plan)
  if (valid.example || (original && (original.simulated || !hardwarePlan(original) ||
    original.slot !== valid.slot || original.name !== valid.name || difference(valid, hardwarePlan(original)!).length)))
    throw Error('invalid_program')
  const previous = library().filter(x => x.plan.slot === valid.slot)
  const counter = 'robd-studio-counter-' + valid.slot
  const serial = Number(localStorage.getItem(counter))
  valid.revisionNo = Math.max(Number.isSafeInteger(serial) && serial >= 0 ? serial : 0,
    ...previous.map(item => item.plan.revisionNo ?? 0)) + 1
  if (valid.revisionNo > 1e9) throw Error('storage_error')
  const id = libraryPrefix + crypto.randomUUID()
  localStorage.setItem(counter, String(valid.revisionNo))
  localStorage.setItem(id, JSON.stringify({ savedAt: Date.now(), plan: valid, original }))
  return valid
}

export function profile(plan: Plan) {
  let altitude = 0, seconds = 0
  const points = [{ seconds, altitude }]
  const rows = plan.steps.map((step, i) => {
    const from = altitude, start = seconds
    const hold = step.mode === 'HLD'
    const jump = hold && from !== step.altitude
    if (hold) points.push({ seconds, altitude: step.altitude })
    const value = physical(step, plan)
    const span = hold ? value : 60 * Math.abs(step.altitude - altitude) / value
    seconds += span
    altitude = step.altitude
    points.push({ seconds, altitude })
    return { ...step, from, start, end: seconds, span, jump, i }
  })
  return { points, seconds, rows }
}

export function issues(plan: Plan) {
  return profile(plan).rows.flatMap(r => {
    const flags: string[] = []
    if (r.jump) flags.push('Direct jump')
    if (!r.span) flags.push('Zero-length change')
    if (!Number.isInteger(displayed(r, plan))) flags.push('Fractional panel value')
    if (!supported(r, plan)) flags.push('Outside planning limits')
    return flags.map(reason => ({ index: r.i, reason }))
  })
}

// Adapt only the computed field. There is no silent rounding of a panel rate.
export function rateForDuration(delta: number, seconds: number, units: Units) {
  const rate = Math.abs(delta) * 60 / seconds
  return seconds > 0 && rate > 0 && rate <= 60000 && Number.isInteger(rate / factor('CHG', units)) ? rate : null
}

export interface Comparison { left: number | null; right: number | null; equal: boolean }
export function alignSteps(plan: Plan, other: Plan): Comparison[] {
  const a = plan.steps, b = other.steps
  const same = (i: number, j: number) => a[i].mode === b[j].mode && a[i].altitude === b[j].altitude &&
    physical(a[i], plan) === physical(b[j], other)
  // Edit distance, with a slightly higher cost for substitution than insertion.
  // A missing row should leave all subsequent unchanged steps aligned.
  const n = a.length, m = b.length
  const costs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n; i >= 0; i--) {
    for (let j = m; j >= 0; j--) {
      costs[i][j] = i === n ? (m - j) * 2 : j === m ? (n - i) * 2 :
        Math.min(costs[i + 1][j] + 2, costs[i][j + 1] + 2, costs[i + 1][j + 1] + (same(i, j) ? 0 : 3))
    }
  }
  const rows: Comparison[] = []
  let i = 0, j = 0
  while (i < n || j < m) {
    if (i < n && j < m && costs[i][j] === costs[i + 1][j + 1] + (same(i, j) ? 0 : 3)) {
      rows.push({ left: i, right: j, equal: same(i, j) })
      i++; j++
    } else if (i < n && costs[i][j] === costs[i + 1][j] + 2) {
      rows.push({ left: i++, right: null, equal: false })
    } else rows.push({ left: null, right: j++, equal: false })
  }
  return rows
}

export function difference(plan: Plan, other: Plan) {
  return alignSteps(plan, other).filter(r => !r.equal).map(r => (r.left ?? r.right!) + 1)
}

export function legacyModes(identity?: string | null) {
  const fields = identity?.split(',').map(f => f.trim())
  return fields?.length === 3 && fields[0] === '6202' && fields[1].startsWith('1.00-') && !!fields[2]
}

export function hardwarePlan(scan?: Readback | null) {
  const info = scan?.evidence
  if (!scan?.complete || !scan.identity || !info || !scan.steps.length || scan.error) return null
  const fields = scan.identity.split(',').map(s => s.trim())
  if (!scan.simulated && (fields.length !== 3 || !fields.every(Boolean) || !['6202', '6202-1'].includes(fields[0]))) return null
  if ((info.mode === 'FSHT' || info.mode === 'OSFT') && !legacyModes(scan.identity)) return null
  try {
    const plan = parsePlan({
      name: scan.name, steps: scan.steps, slot: scan.slot, mode: info.mode,
      units: info.wire.hold, rateUnits: info.wire.rate, display: info.panel, example: scan.simulated,
    })
    if (issues(plan).some(r => r.reason === 'Fractional panel value' || r.reason === 'Zero-length change')) return null
    return plan
  } catch { return null }
}

export function verification(plan?: Plan | null, scan?: Readback | null) {
  if (!plan || !scan || scan.slot !== plan.slot || !!scan.simulated !== !!plan.example) return 'Unverified'
  const read = hardwarePlan(scan)
  if (!read || read.name.length > 10 || plan.name.length > 10 || !plan.steps.length || issues(plan).some(r => r.reason !== 'Direct jump')) return 'Unverified'
  if (read.name !== plan.name || difference(plan, read).length ||
    (read.mode !== 'unknown' && plan.mode !== 'unknown' && read.mode !== plan.mode)) return 'Different'
  return !plan.mode || plan.mode === 'unknown' || read.mode === 'unknown' ? 'Mode unconfirmed' : 'Equivalent steps'
}
