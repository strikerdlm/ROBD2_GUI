import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarClock, Download, Plus, Save, Trash2, Wrench } from 'lucide-react'
import type { ServiceRecord } from '../types'
import { api, bridge } from '../services/api'
import { csv, download, numeric } from '../services/telemetry'
import { Heading, Modal, Problem } from '../components/UI'

const actions = {
  inspection: 'Inspection', calibration: 'Calibration record', sensor: 'Sensor observation', service: 'Service',
} as const
function today() {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function describe(row: ServiceRecord) {
  return Object.entries(row.readings ?? {}).filter(([, p]) => p).map(([key, p]) =>
    [key, new Date(p.ts).toISOString(), p.o2 + '%', p.voltage + ' V'].join(' ')).join(' / ')
}

export function ServiceForm({ close, readings, saved }: {
  close: () => void
  readings?: ServiceRecord['readings']
  saved: (entry: ServiceRecord) => void
}) {
  const { t } = useTranslation()
  const [date, setDate] = useState(today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return <Modal guide="service" title={t('Log maintenance')} close={() => !busy && close()}>
    <form className="stack" onSubmit={async e => {
      e.preventDefault()
      const values = Object.fromEntries(new FormData(e.currentTarget))
      setBusy(true)
      try {
        const result = await api<ServiceRecord>('maintenance', { ...values, due: values.due || null, readings })
        saved(result)
        close()
      } catch (e) { setError((e as Error).message) }
      finally { setBusy(false) }
    }}>
      <label>{t('Equipment ID')}<input required pattern=".*\S.*" name="equipment" maxLength={60} autoFocus /></label>
      <label>{t('Activity')}<select name="action" defaultValue={readings ? 'sensor' : 'inspection'}>
        {Object.entries(actions).map(([key, label]) => <option value={key} key={key}>{t(label)}</option>)}
      </select></label>
      <div className="row wrap">
        <label className="grow">{t('Service date')}<input required type="date" name="date" value={date}
          max={today()} onChange={e => setDate(e.target.value)} /></label>
        <label className="grow">{t('Next due')}<input type="date" name="due" min={date} /></label>
      </div>
      {readings && <p>{t('Attached reference readings')} · {Object.values(readings).filter(Boolean).length}</p>}
      <label>{t('Service notes')}<textarea required name="note" rows={3} maxLength={1000} /></label>
      <Problem code={error} />
      <div className="row end"><button type="button" disabled={busy} onClick={close}>{t('Cancel')}</button>
        <button className="primary" disabled={busy}><Save />{t('Save entry')}</button></div>
    </form>
  </Modal>
}

export function Maintenance() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<ServiceRecord[]>([])
  const [query, setQuery] = useState('')
  const [add, setAdd] = useState(false)
  const [remove, setRemove] = useState<ServiceRecord | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!bridge) return
    let active = true
    api<ServiceRecord[]>('maintenance').then(data => { if (active) setRows(data) })
      .catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [])
  const filtered = rows.filter(row => [row.equipment, row.note, t(actions[row.action])]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const latest = rows.filter((row, i) => row.due && rows.findIndex(previous =>
    previous.due && previous.action === row.action && previous.equipment === row.equipment) === i)
  function exportHistory() {
    download(csv([
      ['equipment', 'activity', 'date', 'next_due', 'note', 'reference_utc_o2_adc12'],
      ...filtered.map(row => [row.equipment, row.action, row.date, row.due, row.note, describe(row)]),
    ]), 'robd2_maintenance_' + today() + '.csv')
  }
  return <>
    <Heading title={t('Maintenance')} description={t('Track service dates and sensor observations. Entries do not change the instrument.')}>
      <div className="row wrap">
        <button disabled={!filtered.length} onClick={exportHistory}><Download />{t('Export CSV')}</button>
        <button className="primary" disabled={!bridge} onClick={() => setAdd(true)}><Plus />{t('Log maintenance')}</button>
      </div>
    </Heading>
    {!bridge && <p>{t('Open the local recorder to use this feature.')}</p>}
    <Problem code={error} />
    {latest.length > 0 && <section className="card panel stack">
      <h2 className="row"><CalendarClock />{t('Service schedule')}</h2>
      {latest.slice().sort((a, b) => a.due!.localeCompare(b.due!)).map(row => <div className="row between wrap" key={row.id}>
        <b>{row.equipment} · {t(actions[row.action])}</b>
        <span className={'badge' + (row.due! <= today() ? ' demo' : '')}>
          {t(row.due! <= today() ? 'Due for review' : 'Next due')} · {row.due}</span>
      </div>)}
    </section>}
    {rows.length > 0 && <input type="search" aria-label={t('Search maintenance')} placeholder={t('Search maintenance')}
      value={query} onChange={e => setQuery(e.target.value)} />}
    {!filtered.length && <section className="card empty stack"><Wrench /><h2>{t('No maintenance entries')}</h2></section>}
    {filtered.map(row => <section className="card panel stack" key={row.id}>
      <div className="row between wrap">
        <div><h2>{row.equipment}</h2><p>{row.date} · {t(actions[row.action])}</p></div>
        <button className="icon" aria-label={t('Delete entry')} onClick={() => setRemove(row)}><Trash2 /></button>
      </div>
      <p className="prewrap">{row.note}</p>
      {row.readings && Object.entries(row.readings).map(([key, point]) => point && <p key={key}>
        {t(key === 'air' ? 'Room air' : 'Pure oxygen')} · {new Date(point.ts).toISOString()} · {numeric(point.o2, 2)}% · ADC 12 {numeric(point.voltage, 3)} V
      </p>)}
    </section>)}
    {add && <ServiceForm close={() => setAdd(false)}
      saved={item => { setQuery(''); setRows([item, ...rows].sort((a, b) => b.date.localeCompare(a.date))) }} />}
    {remove && <Modal guide="schedule" title={t('Delete entry?')} close={() => setRemove(null)}>
      <p>{remove.equipment} · {remove.date} · {remove.note}</p>
      <div className="row end">
        <button onClick={() => setRemove(null)}>{t('Cancel')}</button>
        <button className="destructive" onClick={async () => {
          try {
            await api('maintenance/' + remove.id, undefined, 'DELETE')
            setRows(rows.filter(s => s.id !== remove.id))
          } catch (e) { setError((e as Error).message) }
          setRemove(null)
        }}>{t('Delete entry')}</button>
      </div>
    </Modal>}
  </>
}
