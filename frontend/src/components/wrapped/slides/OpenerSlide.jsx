import { useWrappedText } from './shared'

export default function OpenerSlide({ data }) {
  const { ui, unit } = useWrappedText()
  const subtitle = ui('opener.subtitle', { daysText: unit('days', data.numbers.entry_count) })

  return (
    <div className="flex h-full flex-col justify-center px-3 pb-8 sm:px-5">
      <div className="wrapped-rise">
        <h1 className="max-w-[12ch] text-balance text-[clamp(36px,9vw,54px)] font-bold leading-[1.08] tracking-[-0.035em]">
          {ui('opener.title', { year: data.year })}
        </h1>
        <p className="mt-4 text-body-lg text-on-surface-variant">{subtitle}</p>
      </div>
    </div>
  )
}
