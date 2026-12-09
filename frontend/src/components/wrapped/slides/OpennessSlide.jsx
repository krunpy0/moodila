import { EmblemMedal } from '../WrappedEmblems'
import { archetypeKey, resolveTemplate } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

export default function OpennessSlide({ data, slide }) {
  const { t, language, ui } = useWrappedText()
  const status = data.openness_status
  const key = archetypeKey(status)
  const name = resolveTemplate(status, t, language)
  const description = t(`wrapped.opennessDesc.${key}`, '')
  const preference = status.params?.support_preference
  const visible = Math.round(status.params?.visible_percent ?? 0)

  return (
    <SlideShell slide={slide} overline={ui('openness.overline')}>
      <p className="text-body-md opacity-80">{ui('openness.lead', { year: data.year })}</p>

      <div className="wrapped-paper wrapped-stamp-in flex flex-col items-center rounded-xxl border border-outline-variant/20 p-5 text-center shadow-floating" style={{ '--d': '120ms' }}>
        <div className="wrapped-accent">
          <EmblemMedal templateKey={status.template_key} size={96} spin={false} />
        </div>
        <h2 className="wrapped-display mt-4 break-words text-[clamp(24px,7.4vw,30px)] font-medium leading-tight">{name}</h2>
        <p className="mt-2 text-body-sm text-on-surface-variant">{ui('openness.visible', { percent: visible })}</p>
        {description && <p className="mt-1 text-body-sm text-on-surface-variant">{description}</p>}

        <div className={`mt-4 grid w-full gap-2 ${preference ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <div className="rounded-md bg-surface-container p-3">
            <p className="wrapped-num text-[26px]">{visible}%</p>
            <p className="mt-1 text-label-sm text-on-surface-variant">{ui('openness.statVisible')}</p>
          </div>
          {preference && (
            <div className="rounded-md bg-surface-container p-3">
              <p className="wrapped-display text-headline-sm font-semibold leading-tight">
                «{ui(`openness.preference.${preference}`)}»
              </p>
              <p className="mt-1 text-label-sm text-on-surface-variant">{ui('openness.statPreference')}</p>
            </div>
          )}
        </div>
      </div>
    </SlideShell>
  )
}
