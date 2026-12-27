import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { es } from './translations'

const language = localStorage.getItem('language') ?? (navigator.language.startsWith('es') ? 'es' : 'en')
i18n.on('languageChanged', lang => {
  document.documentElement.lang = lang
  localStorage.setItem('language', lang)
})
i18n.use(initReactI18next).init({
  resources: { en: { translation: {} }, es: { translation: es } },
  lng: language, fallbackLng: 'en', keySeparator: false, nsSeparator: false,
  interpolation: { escapeValue: false },
})

export default i18n
