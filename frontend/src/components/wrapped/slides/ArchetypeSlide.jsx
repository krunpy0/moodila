import WrappedStoryIcon from '../WrappedStoryIcon'
import { archetypeKey, resolveTemplate } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

export default function ArchetypeSlide({ data, slide }) {
  const { t, language, ui } = useWrappedText()
  const archetype = data.archetype
  const key = archetypeKey(archetype)
  const name = resolveTemplate(archetype, t, language)
  const role = resolveTemplate(archetype.role, t, language)
  const description = t(`wrapped.archetypeDesc.${key}`, '')

  return (
    <SlideShell slide={slide} overline={ui('archetype.overline')}>
      <div className="my-auto">
        <article className="wrapped-rise rounded-2xl bg-surface-container-lowest p-5 shadow-card">
          <WrappedStoryIcon kind="archetype" name={key} />
          <h2 className="mt-4 break-words text-headline-xl">{name}</h2>
          {role && (
            <span
              className="mt-2 inline-block text-label-lg font-semibold text-primary"
            >
              {ui('archetype.role', { role })}
            </span>
          )}
          {description && (
            <p className="mt-3 text-body-md text-on-surface-variant">
              {description}
            </p>
          )}
        </article>
      </div>
    </SlideShell>
  )
}
