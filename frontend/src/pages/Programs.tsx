import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Plus, Save, Trash2 } from 'lucide-react'
import { Heading, Problem } from '../components/UI'
import { download, numeric } from '../services/telemetry'

import { ProgramReadback } from '../components/ProgramReadback'
import { readDraft } from '../services/programs'
import type { Plan, Step, Monitor } from '../types'

export function Programs({ monitor }: { monitor: Monitor }) {
  const { t } = useTranslation()
  const [slot, setSlot] = useState(1)
  const [draft, setDraft] = useState(() => readDraft(1))
  const [mode, setMode] = useState<Step['mode']>('HLD')
  const [problem, setProblem] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const { name, steps } = draft

  function save(next: Plan) {
    try {
      localStorage.setItem('program-' + slot, JSON.stringify(next))
      setDraft(next)
      setDirty(false)
      setProblem(null)
    } catch { setProblem('storage_error') }
  }

  return <>
    <Heading title={t('Programs')} description={t('Edit a local draft and compare it with the instrument. No settings are changed.')}>
      <button disabled={!steps.length || !name.trim() || dirty}
        onClick={() => download(JSON.stringify(draft, null, 2), 'program-' + slot + '.json', 'application/json')}>
        <Download />{t('Export draft')}</button>
    </Heading>
    <Problem code={problem} />
    <section className="card panel stack">
      <form className="row wrap end-align" onSubmit={e => { e.preventDefault(); save(draft) }}>
        <label>{t('Program')}
          <select disabled={dirty} value={slot} onChange={e => {
            const n = Number(e.target.value)
            setSlot(n)
            setDraft(readDraft(n))
          }}>
            {Array.from({ length: 20 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
        <label className="grow">{t('Program name')}
          <input value={name} maxLength={10} required pattern=".*\S.*" onChange={e => {
            setDirty(true)
            setDraft({ ...draft, name: e.target.value })
          }} />
        </label>
        <button disabled={!dirty || !name.trim()}><Save />{t('Save name')}</button>
        {dirty && <button type="button" onClick={() => { setDraft(readDraft(slot)); setDirty(false) }}>{t('Cancel')}</button>}
      </form>
      <form className="row wrap end-align" onSubmit={e => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        save({ ...draft, steps: [...steps, { mode, altitude: Number(form.get('altitude')), value: Number(form.get('value')) }] })
      }}>
        <label className="grow">{t('Draft units')}
          <select value={draft.units} disabled={dirty || !!steps.length} onChange={e => {
            save({ ...draft, units: e.target.value as Plan['units'] })
          }}>
            <option value="min">{t('Minutes and ft/min')}</option>
            <option value="s">{t('Seconds and ft/s')}</option>
          </select>
        </label>
        <label className="grow">{t('Mode')}
          <select value={mode} onChange={e => setMode(e.target.value as Step['mode'])}>
            <option value="HLD">{t('Hold')}</option><option value="CHG">{t('Change')}</option>
          </select>
        </label>
        <label className="grow">{t('Target altitude')} (ft)
          <input name="altitude" type="number" min="0" max="34000" defaultValue="0" required />
        </label>
        <label className="grow">{t(mode === 'HLD' ? draft.units === 'min' ? 'Duration (min)' : 'Duration (s)' : draft.units === 'min' ? 'Rate (ft/min)' : 'Rate (ft/s)')}
          <input key={mode} name="value" type="number" min="1" max={mode === 'HLD' ? (draft.units === 's' ? 3600 : 60) : 60000}
            defaultValue={mode === 'HLD' ? 1 : 1000} required />
        </label>
        <button className="primary" disabled={dirty || !name.trim() || steps.length >= 98}><Plus />{t('Add step')}</button>
      </form>
    </section>
    <section className="card samples">
      <header><h2>{t('Program steps')} · {steps.length} / 98</h2></header>
      <div className="table-wrap"><table>
        <thead><tr><th>#</th><th>{t('Mode')}</th><th>{t('Altitude')}</th><th>{t('Value')}</th><th /></tr></thead>
        <tbody>
          {steps.map((s, index) => <tr key={index}>
            <td>{index + 1}</td><td>{s.mode}</td><td>{numeric(s.altitude, 6, 0)} ft</td><td>{numeric(s.value, 6, 0)} {s.mode === 'CHG' && 'ft/'}{draft.units}</td>
            <td><button className="icon" aria-label={t('Remove step') + ' ' + (index + 1)} disabled={dirty}
              onClick={() => save({ ...draft, steps: steps.filter((_, i) => i !== index) })}><Trash2 /></button></td>
          </tr>)}
          <tr><td>{steps.length + 1}</td><td>END</td><td colSpan={3} /></tr>
        </tbody>
      </table></div>
    </section>
    <ProgramReadback key={slot + '-' + monitor.link + '-' + monitor.source} monitor={monitor} draft={draft} />
  </>
}
