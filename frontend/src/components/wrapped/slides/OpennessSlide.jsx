import WrappedStoryIcon from '../WrappedStoryIcon'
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
      <article className="wrapped-rise my-auto rounded-2xl bg-surface-container-lowest p-5 shadow-card">
        <WrappedStoryIcon kind="openness" name={key} />
        <h2 className="mt-4 break-words text-headline-xl">{name}</h2>
        {description && <p className="mt-1 text-body-sm text-on-surface-variant">{description}</p>}

        <dl className="mt-4 divide-y divide-outline-variant/25 border-t border-outline-variant/25">
          <div className="flex items-baseline justify-between gap-2 py-3">
            <dt className="text-body-sm text-on-surface-variant">{ui('openness.statVisible')}</dt>
            <dd className="text-headline-md tabular-nums">{visible}%</dd>
          </div>
          {preference && (
            <div className="flex items-baseline justify-between gap-2 pt-3">
              <dt className="text-body-sm text-on-surface-variant">{ui('openness.statPreference')}</dt>
              <dd className="text-right text-label-lg">{ui(`openness.preference.${preference}`)}</dd>
            </div>
          )}
        </dl>
      </article>
    </SlideShell>
  )
}
