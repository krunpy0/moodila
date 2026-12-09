import { EmblemMedal } from '../WrappedEmblems'
import { archetypeKey, resolveTemplate } from '../../../utils/wrappedModel'
import { haptics } from '../../../utils/haptics'
import { useEffect } from 'react'
import { SlideShell, useWrappedText } from './shared'

export default function ArchetypeSlide({ data, slide }) {
  const { t, language, ui } = useWrappedText()
  const archetype = data.archetype
  const key = archetypeKey(archetype)
  const name = resolveTemplate(archetype, t, language)
  const role = resolveTemplate(archetype.role, t, language)
  const description = t(`wrapped.archetypeDesc.${key}`, '')

  useEffect(() => {
    const id = window.setTimeout(() => haptics.impact(), 520)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <SlideShell slide={slide} overline={ui('archetype.overline')}>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center">
        <div style={{ animationDelay: '150ms' }}>
          <EmblemMedal templateKey={archetype.template_key} size={132} />
        </div>
        <h2
          className="wrapped-display wrapped-rise break-words text-[clamp(30px,9.4vw,36px)] font-medium italic leading-tight"
          style={{ '--d': '350ms' }}
        >
          {name}
        </h2>
        {role && (
          <span
            className="wrapped-rise rounded-full bg-primary px-4 py-1.5 text-label-lg font-semibold text-on-primary"
            style={{ '--d': '520ms' }}
          >
            {ui('archetype.role', { role })}
          </span>
        )}
        {description && (
          <p className="wrapped-rise mx-auto max-w-[290px] text-body-md opacity-80" style={{ '--d': '560ms' }}>
            {description}
          </p>
        )}
      </div>
    </SlideShell>
  )
}
