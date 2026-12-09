import { useWrappedText } from './slides/shared'

export function WrappedIcon({ name }) {
  return <span className="material-symbols-outlined text-[22px]" aria-hidden="true">{name}</span>
}

export function WrappedButton({ icon, label, className = '', ...props }) {
  return (
    <button type="button" aria-label={label} title={label} className={`wrapped-control ${className}`} {...props}>
      <WrappedIcon name={icon} />
    </button>
  )
}

export function WrappedYearPicker({ data, onYearChange }) {
  const { ui } = useWrappedText()
  const years = [...new Set([data.year, ...(data.available_years ?? [])])].sort((a, b) => b - a)
  if (years.length < 2) return null

  return (
    <select value={data.year} onChange={(event) => onYearChange(Number(event.target.value))} aria-label={ui('hub.year')} className="wrapped-control rounded-full bg-surface-container-lowest px-3 text-label-lg tabular-nums text-on-surface">
      {years.map((year) => <option key={year} value={year}>{year}</option>)}
    </select>
  )
}
