import { Link } from 'react-router-dom'
import WrappedBackdrop from '../WrappedBackdrop'
import { WrappedButton, WrappedYearPicker } from '../WrappedControls'
import { useWrappedText } from './shared'

const RADIUS = 54
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export default function InsufficientDataView({ data, onClose, onYearChange }) {
  const { ui, unit } = useWrappedText()
  const count = data.numbers.entry_count
  const remaining = data.entries_until_unlock
  const progress = Math.min(1, count / 5)

  return (
    <div className="wrapped-slide wrapped-f-b relative flex h-full min-h-0 flex-col px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]">
      <WrappedBackdrop seed={data.year} />
      <div className="relative flex justify-end gap-2">
        <WrappedYearPicker data={data} onYearChange={onYearChange} />
        <WrappedButton icon="close" label={ui('close')} onClick={onClose} />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative h-40 w-40" role="img" aria-label={ui('insufficient.ring')}>
          <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
            <circle cx="64" cy="64" r={RADIUS} fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="8" />
            <circle
              cx="64"
              cy="64"
              r={RADIUS}
              fill="none"
              stroke="rgb(var(--color-primary))"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
              style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className="wrapped-num text-[34px]">{ui('insufficient.progress', { count })}</p>
            <p className="text-label-sm opacity-70">{ui('insufficient.progressLabel')}</p>
          </div>
        </div>
        <h1 className="wrapped-display mt-6 text-headline-xl font-medium leading-tight">{ui('insufficient.title')}</h1>
        <p className="mt-2 max-w-[300px] text-body-md opacity-80">
          {ui('insufficient.body', { remaining: unit('entries', remaining), year: data.year })}
        </p>
        <Link
          to="/entries/new"
          className="relative mt-6 inline-flex min-h-[48px] items-center rounded-full bg-primary px-6 text-label-lg font-semibold text-on-primary shadow-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {ui('insufficient.cta')}
        </Link>
      </div>
    </div>
  )
}
