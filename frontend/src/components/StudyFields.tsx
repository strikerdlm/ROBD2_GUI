import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Network, Radio } from 'lucide-react'
import type { Details, LabStream, LabStatus } from '../types'
import { api } from '../services/api'
import { numeric } from '../services/telemetry'
import { Problem } from './UI'

export function StudyFields({ details }: { details?: Details }) {
  const { t } = useTranslation()
  return <div className="row wrap">
    <label className="grow">{t('Study')}<input name="study" maxLength={64} defaultValue={details?.study} /></label>
    <label className="grow">{t('Subject code')}<input name="subject" maxLength={48} defaultValue={details?.subject} /></label>
    <label className="grow">{t('Tags')}<input name="tags" maxLength={160} defaultValue={details?.tags} /></label>
  </div>
}

const states: Record<LabStatus['state'], string> = {
  opening: 'Connecting', receiving: 'Receiving', unavailable: 'Unavailable', quiet: 'No recent samples',
}

export function LabIndicators({ details }: { details?: Details }) {
  const { t } = useTranslation()
  if (!details?.streams?.length) return null
  return <div className="row wrap lab-indicators" aria-label={t('Lab streams')}>
    <Network />
    {details.streams.map((stream, index) => {
      const status = details.streamStats?.[index]
      const warning = status?.state === 'unavailable' || status?.state === 'quiet' || !!status?.dropped
      return <span key={index} className={'badge' + (warning ? ' demo' : status?.state === 'receiving' ? ' green' : '')}>
        {stream.name} · {t(states[status?.state ?? 'opening'])} · {status?.count ?? 0}
        {!!status?.dropped && ' · ' + t('Dropped locally') + ' ' + status.dropped}
      </span>
    })}
  </div>
}

export function LabPicker() {
  const { t } = useTranslation()
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sources, setSources] = useState<(LabStream & { id: string })[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!sources?.length) return
    const timer = setTimeout(() => {
      setError('lab_rescan')
      // Keep chosen IDs in the form. Silently removing them would start a
      // recording without the requested streams if the operator took too long.
    }, 115000)
    return () => clearTimeout(timer)
  }, [sources])

  async function scan() {
    setError(null)
    setBusy(true)
    setSelected([])
    setSources(null)
    try { setSources(await api('lab/scan', { consent: true })) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  return <details className="fold">
    <summary><Network />{t('Lab streams')} · {selected.length}</summary>
    <div className="stack">
      <p>{t('LSL discovers sources on the lab network. Select up to four streams. Clock offsets are estimates. No ROBD2 readings are broadcast.')}</p>
      <label className="row"><input type="checkbox" checked={consent} disabled={busy}
        onChange={e => { setConsent(e.target.checked); setSources(null); setSelected([]); setError(null) }} />
        {t('I have permission to discover and record these streams.')}</label>
      <button disabled={!consent || busy} type="button" onClick={scan}><Radio />{t(busy ? 'Searching…' : 'Find LSL streams')}</button>
      <Problem code={error} />
      {sources?.length === 0 && <p>{t('No compatible streams found.')}</p>}
      {sources?.map(stream => <label className="row" key={stream.id}>
        <input type="checkbox" name="streams" value={stream.id}
          checked={selected.includes(stream.id)}
          disabled={selected.length === 4 && !selected.includes(stream.id)}
          onChange={e => setSelected(e.target.checked ? [...selected, stream.id] : selected.filter(s => s !== stream.id))} />
        <span>{stream.name} · {stream.type} · {stream.channels} {t('channels')} · {stream.rate ? numeric(stream.rate, 9, 0) + ' Hz' : t('Irregular')}</span>
      </label>)}
    </div>
  </details>
}
