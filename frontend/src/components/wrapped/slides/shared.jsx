import { useLanguage } from '../../../context/LanguageContext'
import { getLocalizedTag } from '../../../utils/moods'
import { unitText } from '../../../utils/wrappedModel'

/** Localization shortcuts shared by every slide. */
export function useWrappedText() {
  const { t, language } = useLanguage()
  return {
    t,
    language,
    ui: (key, params) => t(`wrapped.ui.${key}`, params),
    unit: (unit, amount) => unitText(t, language, unit, amount),
    tag: (name) => getLocalizedTag(name, t),
  }
}

export function chapterLabel(slide) {
  return String(slide.chapter).padStart(2, '0')
}

/** Standard slide frame: numbered overline + content, fills the safe zone. */
export function SlideShell({ slide, overline, children, className = '' }) {
  return (
    <div className={`flex h-full min-h-0 flex-col gap-3 sm:gap-4 ${className}`}>
      <p className="wrapped-rise text-overline uppercase tracking-[0.1em] opacity-70">
        {chapterLabel(slide)} · {overline}
      </p>
      {children}
    </div>
  )
}

/** Kinetic masked line reveal. `lines` is an array of strings (or nodes). */
export function RevealLines({ lines, className = '', delay = 0, as: Tag = 'span' }) {
  return (
    <Tag className={`block ${className}`}>
      {lines.map((line, i) => (
        <span key={i} className="wrapped-line">
          <span style={{ '--i': i, '--d': `${delay}ms` }}>{line}</span>
        </span>
      ))}
    </Tag>
  )
}

export function Pill({ children, className = '', style }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-label-sm font-semibold ${className}`}
      style={style}
    >
      {children}
    </span>
  )
}

export function delayStyle(ms) {
  return { '--d': `${ms}ms` }
}
