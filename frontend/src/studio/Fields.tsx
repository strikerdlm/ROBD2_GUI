import { useTranslation } from 'react-i18next'
import { legacyModes, modes } from '../services/programs'
import type { ProgramMode, Step, TimeUnit, Units } from '../types'

export function ModeSelect({ identity, value, change }: {
  identity?: string | null; value: ProgramMode; change: (mode: ProgramMode) => void
}) {
  const { t } = useTranslation()
  const choices: ProgramMode[] = ['unknown', 'HRT']
  if (legacyModes(identity)) choices.push('FSHT', 'OSFT')
  return <label>{t('Program type')}
    <select value={value} onChange={e => change(e.target.value as ProgramMode)}>
      {!choices.includes(value) && <option disabled value={value}>{value} · {t('Unverified')}</option>}
      {choices.map(k => <option key={k} value={k}>{k === 'unknown' ? t(modes[k]) : k + ' · ' + t(modes[k])}</option>)}
    </select>
  </label>
}

export function UnitFields({ value, change }: { value: Units; change: (u: Units) => void }) {
  const { t } = useTranslation()
  return <div className="studio-fields">
    <label>{t('Hold time')}
      <select aria-label={t('Draft units') + ' · ' + t('Hold time')} value={value.hold}
        onChange={e => change({ ...value, hold: e.target.value as TimeUnit })}>
        <option value="min">{t('Minutes')}</option>
        <option value="s">{t('Seconds')}</option>
      </select>
    </label>
    <label>{t('Altitude rate')}
      <select value={value.rate} onChange={e => change({ ...value, rate: e.target.value as TimeUnit })}>
        <option value="min">ft/min</option>
        <option value="s">ft/s</option>
      </select>
    </label>
  </div>
}

export function ReadUnits({ name, label }: { name: string; label: string }) {
  const { t } = useTranslation()
  return <fieldset className="studio-fields">
    <legend>{label}</legend>
    {(['HLD', 'CHG'] as Step['mode'][]).map(m => <label key={m}>
      {t(m === 'HLD' ? 'Hold time' : 'Altitude rate')}
      <select required name={name + m} defaultValue="" aria-label={label + ' · ' + m}>
        <option value="">{t('Confirm units')}</option>
        <option value="min">{m === 'HLD' ? 'min' : 'ft/min'}</option>
        <option value="s">{m === 'HLD' ? 's' : 'ft/s'}</option>
      </select>
    </label>)}
  </fieldset>
}
