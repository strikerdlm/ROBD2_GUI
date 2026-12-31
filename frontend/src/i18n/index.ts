import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { es } from './translations'
import { guide } from './guide.ts'
import { studio } from './studio'
import { workstation } from './workstation'

const saved = localStorage.getItem('language')
const language = saved === 'es' || saved === 'en' ? saved : (navigator.language.startsWith('es') ? 'es' : 'en')
i18n.on('languageChanged', lang => {
  document.documentElement.lang = lang
  document.title = 'ROBD2 · ' + (lang === 'es' ? 'Telemetría' : 'Telemetry')
  localStorage.setItem('language', lang)
})
i18n.use(initReactI18next).init({
  resources: { en: { translation: {} }, es: { translation: { ...es, ...workstation, ...studio, ...guide } } },
  lng: language, fallbackLng: 'en', keySeparator: false, nsSeparator: false,
  interpolation: { escapeValue: false },
})

export default i18n
