import type { Conditions, SensorBinding, StartDetails } from '../types/index.ts'
import { parsePlan } from './programs.ts'

export const sensorOptions = [
  { role: 'etco2', unit: 'mmHg' }, { role: 'etco2', unit: 'kPa' },
  { role: 'respiration', unit: 'bpm' }, { role: 'station', unit: 'hPa' },
] as const

export const sensorNames = { etco2: 'End-tidal CO₂', respiration: 'Respiratory rate', station: 'Station pressure' }
export const conditionLabels = {
  protocol: 'Procedure and revision', task: 'Task', workload: 'Workload',
  baseline: 'Baseline observation', observer: 'Verifier code', pressureSource: 'Pressure source',
} as const

export function startDetails(form: FormData): StartDetails {
  const field = (key: string) => String(form.get(key) ?? '').trim()
  const conditions: Conditions = {
    protocol: field('protocol'), task: field('task'), workload: field('workload'), baseline: field('baseline'),
    observer: field('observer'), pilotTest: form.has('pilotTest'), prerequisites: form.has('prerequisites'),
    elevation: field('elevation') ? Number(field('elevation')) : null,
    pressure: field('station') ? Number(field('station')) : null,
    pressureSource: field('pressureSource'), pressureAt: field('pressureAt') ? Date.parse(field('pressureAt')) : null,
  }
  if (conditions.prerequisites && !conditions.observer) throw Error('invalid_request')
  if (conditions.pressure != null && (!conditions.pressureSource || !conditions.pressureAt ||
    conditions.pressureAt <= 0 || conditions.pressureAt > Date.now() + 60000)) throw Error('pressure_missing')
  const hasConditions = Object.values(conditions).some(value => value !== false && value !== '' && value !== null)
  // The recorder indexes streams by form order, independent of click order.
  const sensors = form.getAll('streams').flatMap((id, stream): SensorBinding[] => {
    const role = field('role-' + id)
    if (!role) return []
    const selected = sensorOptions[Number(role)]
    if (!selected) throw Error('sensor_mismatch')
    return [{ ...selected, stream, channel: Number(field('channel-' + id)) - 1 }]
  })
  return {
    subject: field('subject'), study: field('study'), tags: field('tags'), sensors,
    ...(field('plan') && { selectedPlan: parsePlan(JSON.parse(field('plan'))) }),
    ...(field('readId') && { readId: field('readId') }),
    ...(hasConditions && { conditions }),
  }
}
