// ROBD2 Programming and Technical Guide Rev 8, Appendix H. These are
// reference points for planning, never instructions to the instrument.
// Feet, tidal volume (mL), breaths/min, air and nitrogen flows (L/min).
const reference = [
  [0, 500, 14, 50, 0], [5000, 500, 14, 24.7, 5.3], [10000, 536, 14, 24.8, 12.2],
  [13000, 536, 14, 24.7, 17.3], [15000, 536, 14, 24.7, 21.3],
  [18000, 593, 14, 23.4, 26.6], [20000, 700, 15, 21.2, 28.8],
  [22000, 800, 16, 19.2, 30.8], [25000, 825, 19, 16.4, 33.6],
  [28000, 850, 23, 15.6, 40.4], [30000, 900, 27, 12.9, 39.1],
  [34000, 933, 30, 10.9, 45.1],
]

export function flows(feet: number) {
  if (!Number.isFinite(feet) || feet < 0 || feet > 34000) throw RangeError('Altitude')
  const i = Math.max(1, reference.findIndex(row => row[0] >= feet))
  const a = reference[i - 1]
  const b = reference[i]
  const fraction = (feet - a[0]) / (b[0] - a[0])
  const at = (column: number) => a[column] + (b[column] - a[column]) * fraction
  return { ventilation: at(1) * at(2) / 1000, air: at(3), nitrogen: at(4) }
}

export function physiology(feet: number, co2: number) {
  const { ventilation } = flows(feet)
  const meters = feet * .3048
  const pressure = 760 * (1 - 2.25577e-5 * meters) ** 5.25588
  // Simplified room-air alveolar gas equation and an assumed 5 mmHg A-a
  // gradient. PaCO₂ is an input, not a prediction of altitude adaptation.
  const alveolar = (pressure - 47) * .2095 - co2 / .8
  const arterial = alveolar - 5
  // Severinghaus (1979), eq. 1, doi:10.1152/jappl.1979.46.3.599
  const saturation = arterial > 0 ? 100 / (1 + 23400 / (arterial ** 3 + 150 * arterial)) : null
  return { meters, pressure, ventilation, pao2: alveolar > 0 ? alveolar : null, saturation }
}

export const defaults = {
  altitude: 10000, co2: 40, minutes: 20, recovery: 5, oxygenFlow: 50,
  students: 20, weeks: 26, margin: 10, airPrice: 17853, n2Price: 17838, o2Price: 19654,
  airCapacity: 10, n2Capacity: 9, o2Capacity: 10,
}

export function budget(inputs: typeof defaults) {
  const { air, nitrogen } = flows(inputs.altitude)
  const { minutes, recovery, oxygenFlow, students, weeks, margin } = inputs
  const volumes = [air * minutes, nitrogen * minutes, oxygenFlow * recovery].map(v => v / 1000)
  const prices = [inputs.airPrice, inputs.n2Price, inputs.o2Price]
  const capacities = [inputs.airCapacity, inputs.n2Capacity, inputs.o2Capacity]
  const limits = volumes.map((v, i) => v > 0 ? Math.floor(capacities[i] / v) : Infinity)
  const weekly = volumes.map(v => v * students)
  const totals = weekly.map(v => v * weeks)
  const cost = volumes.reduce((sum, v, i) => sum + v * prices[i], 0)
  return { volumes, weekly, totals, limits, capacity: Math.min(...limits), cost,
    total: cost * students * weeks, withMargin: cost * students * weeks * (1 + margin / 100) }
}
