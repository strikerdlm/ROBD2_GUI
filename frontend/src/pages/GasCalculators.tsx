import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { budget, defaults, physiology } from '../services/calculations'
import { numeric } from '../services/telemetry'
import { Heading } from '../components/UI'

type Field = keyof typeof defaults
const fields: Record<Field, [string, number, number, number?]> = {
  altitude: ['Altitude (ft)', 0, 34000], co2: ['PaCO₂ (mmHg)', 1, 100, .1],
  minutes: ['Duration (min)', 1, 1440], recovery: ['Recovery (min)', 0, 1440],
  oxygenFlow: ['Recovery O₂ (L/min)', 0, 200, .1], students: ['Students per week', 1, 10000],
  weeks: ['Weeks', 1, 520], margin: ['Contingency (%)', 0, 100, .1],
  airPrice: ['Air (COP/m³)', 0, 10000000], n2Price: ['N₂ (COP/m³)', 0, 10000000],
  o2Price: ['O₂ (COP/m³)', 0, 10000000], airCapacity: ['Air (m³)', 0, 1000, .01],
  n2Capacity: ['N₂ (m³)', 0, 1000, .01], o2Capacity: ['O₂ (m³)', 0, 1000, .01],
}
const tabs = ['Physiology', 'Consumption', 'Cylinder capacity', 'Session cost']
const gases = ['Air', 'N₂', 'O₂']

function Results({ values, tab }: { values: typeof defaults; tab: number }) {
  const { t } = useTranslation()
  const { pressure, pao2, saturation, meters, ventilation } = physiology(values.altitude, values.co2)
  const { volumes, weekly, totals, limits, capacity, cost, total, withMargin } = budget(values)
  function item(name: string, n: number | null, unit: string, digits = 2) {
    return <div className="row between result-line" key={name}>
      <span>{t(name)}</span><b>{n == null || !Number.isFinite(n) ? '—' :
        numeric(n, digits, 0) + ' ' + unit}</b>
    </div>
  }
  return <section className="card panel stack">
    <h2>{t('Estimates')}</h2>
    {tab === 0 ? <>
      {item('Altitude', meters, 'm')}
      {item('Barometric pressure', pressure, 'mmHg')}
      {item('Alveolar O₂', pao2, 'mmHg')}
      {item('Model SaO₂', saturation, '%')}
      {item('Reference ventilation', ventilation, 'L/min')}
      {saturation == null && <div className="notice">{t('Outside the model domain. Check the PaCO₂ assumption.')}</div>}
      <p>{t('Room air model with fixed PaCO₂, R = 0.8, 5 mmHg gradient and standard dissociation curve. Does not model acclimatization or predict individual readings.')}</p>
    </> : <>
      {gases.map((gas, i) => item(gas, volumes[i], 'm³', 3))}
      {tab === 1 && <>
        <h3>{t('Per week')}</h3>
        {gases.map((gas, i) => item(gas, weekly[i], 'm³', 3))}
        <h3>{t('Total')}</h3>
        {gases.map((gas, i) => item(gas, totals[i], 'm³', 3))}
        {item('Cost', total, 'COP', 0)}
        {item('With contingency', withMargin, 'COP', 0)}
      </>}
      {tab === 2 && <>
        <h3>{t('Whole sessions per gas')}</h3>
        {gases.map((gas, i) => item(gas, limits[i], ''))}
        {item('Session capacity', capacity, '')}
      </>}
      {tab === 3 && item('Session cost', cost, 'COP', 0)}
      <p>{t('Per-session gas volumes use linearly interpolated Appendix H flows at constant altitude and the specified oxygen flow during recovery. Excludes startup and losses.')}</p>
    </>}
  </section>
}

export function GasCalculators() {
  const { t } = useTranslation()
  const [tab, setTab] = useState(0)
  const [values, setValues] = useState(defaults)
  const keys: Field[] = ['altitude']
  if (tab === 0) keys.push('co2')
  else {
    keys.push('minutes', 'recovery', 'oxygenFlow')
    if (tab === 1) keys.push('students', 'weeks', 'margin')
    if (tab === 2) keys.push('airCapacity', 'n2Capacity', 'o2Capacity')
    else keys.push('airPrice', 'n2Price', 'o2Price')
  }
  const valid = keys.every(key => {
    const [, min, max, step = 1] = fields[key]
    const value = values[key]
    return value >= min && value <= max && Math.abs(value / step - Math.round(value / step)) < 1e-7
  })
  return <>
    <Heading title={t('Gas calculators')} description={t('Educational estimates only. Verify assumptions independently before use.')} />
    <div className="row wrap" data-guide-topic={['physiology', 'consumption', 'capacity', 'cost'][tab]}>{tabs.map((title, i) => <button key={title} aria-pressed={tab === i}
      className={tab === i ? 'primary' : ''} onClick={() => setTab(i)}>{t(title)}</button>)}</div>
    <div className="columns">
      <section className="card panel stack">
        <div className="row between"><h2>{t('Inputs')}</h2>
          <button className="plain link" onClick={() => setValues(defaults)}>{t('Reset')}</button></div>
        <div className="columns inputs">
          {keys.map(key => {
            const [label, min, max, step = 1] = fields[key]
            return <label key={key}>{t(label)}
              <input type="number" required min={min} max={max} step={step}
                value={Number.isNaN(values[key]) ? '' : values[key]}
                onChange={e => setValues({ ...values, [key]: e.target.valueAsNumber })} /></label>
          })}
        </div>
      </section>
      {valid ? <Results values={values} tab={tab} /> : <p className="notice">{t('Check the highlighted inputs.')}</p>}
    </div>
  </>
}
