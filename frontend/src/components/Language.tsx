import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Globe2 } from 'lucide-react'
import { api, bridge } from '../services/api'

// The native launcher and all dashboard tabs share one saved preference.
export function Language() {
  const { t, i18n } = useTranslation()
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!bridge || saving || failed) return
    let active = true
    const sync = async () => {
      const saved = await api<{ language: string | null }>('preferences').catch(() => null)
      const lang = saved?.language
      if (active && (lang === 'es' || lang === 'en') && lang !== i18n.language) void i18n.changeLanguage(lang)
    }
    void sync()
    const timer = window.setInterval(sync, 3000)
    return () => { active = false; clearInterval(timer) }
  }, [i18n, saving, failed])

  async function set(language: string) {
    void i18n.changeLanguage(language)
    if (!bridge) return
    setFailed(false)
    setSaving(true)
    try { await api('preferences', { language }) }
    catch { setFailed(true) }
    finally { setSaving(false) }
  }

  return <label className="language row">
    <Globe2 />
    <span className="long-lang">{i18n.language === 'es' ? 'Español' : 'English'}</span>
    <span className="short-lang">{i18n.language.toUpperCase()}</span>
    <ChevronDown size={14} />
    <select aria-label={t('Language')} value={i18n.language} disabled={saving}
      onChange={e => void set(e.target.value)}>
      <option value="en">English</option>
      <option value="es">Español</option>
    </select>
    {failed && <small role="status">{t('Browser only')}</small>}
  </label>
}
