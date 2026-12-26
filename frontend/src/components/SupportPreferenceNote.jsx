import { useLanguage } from '../context/LanguageContext'
import { SUPPORT_PREFERENCES } from '../utils/supportPreferences'

export default function SupportPreferenceNote({ value }) {
  const { t } = useLanguage()
  if (!SUPPORT_PREFERENCES.includes(value)) return null
  return (
    <p className="mt-sm text-body-sm leading-relaxed text-on-surface-variant">
      <span className="font-semibold">{t(`support.${value}`)}</span>
      {' — '}{t(`support.${value}Hint`)}
    </p>
  )
}
