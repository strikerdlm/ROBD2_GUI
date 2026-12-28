import type { Plan, Step } from '../types/index.ts'

export function readDraft(slot: number): Plan {
  const blank: Plan = { name: '', steps: [], slot, units: 'min' }
  try {
    const plan = JSON.parse(localStorage.getItem('program-' + slot) ?? '{}')
    if (typeof plan?.name !== 'string' || !Array.isArray(plan.steps) || plan.steps.length > 98 ||
      !plan.steps.every((s: Step) => (s.mode === 'HLD' || s.mode === 'CHG') &&
        Number.isFinite(s.value) && s.value > 0 && s.value <= 60000 &&
        Number.isFinite(s.altitude) && s.altitude >= 0 && s.altitude <= 34000)) return blank
    return { ...blank, name: plan.name, steps: plan.steps, units: plan.units === 's' ? 's' : 'min' }
  } catch { return blank }
}

export function profile(plan: Plan) {
  let altitude = 0
  let seconds = 0
  const points = [{ seconds, altitude }]
  for (const step of plan.steps) {
    if (step.mode === 'HLD') points.push({ seconds, altitude: step.altitude })
    const span = step.mode === 'HLD' ? step.value : Math.abs(step.altitude - altitude) / step.value
    seconds += span * (plan.units === 'min' ? 60 : 1)
    altitude = step.altitude
    points.push({ seconds, altitude })
  }
  return { points, seconds }
}

export function difference(plan: Plan, other: Plan) {
  const changes: number[] = []
  for (let i = 0; i < Math.max(plan.steps.length, other.steps.length); i++) {
    const a = plan.steps[i], b = other.steps[i]
    if (!a || !b || a.mode !== b.mode || a.altitude !== b.altitude ||
      a.value !== b.value || plan.units !== other.units) changes.push(i + 1)
  }
  return changes
}
