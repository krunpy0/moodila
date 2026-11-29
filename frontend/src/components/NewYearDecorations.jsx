import { useTheme } from '../context/ThemeContext'
import './NewYearDecorations.css'

const flakes = [
  { left: 7, top: 9, size: 12, duration: 26 },
  { left: 91, top: 18, size: 15, duration: 22 },
  { left: 4, top: 35, size: 16, duration: 19 },
  { left: 95, top: 52, size: 12, duration: 25 },
  { left: 6, top: 76, size: 13, duration: 23 },
  { left: 90, top: 89, size: 17, duration: 18 },
  { left: 31, top: 3, size: 11, duration: 28 },
]

export default function NewYearDecorations() {
  const { theme } = useTheme()
  const active = theme.startsWith('new-year-')
  if (!active) return null

  return (
    <div className="winter-background" aria-hidden="true">
      {flakes.map(({ left, top, size, duration }) => <svg key={left} viewBox="0 0 24 24"
        style={{
          left: `${left}%`,
          width: size,
          height: size,
          '--flake-top': `${top}%`,
          '--fall-duration': `${duration}s`,
          '--fall-delay': `${-duration * top / 100}s`,
        }}>
        <g fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
          {[0, 60, 120].map(angle => <path key={angle} transform={`rotate(${angle} 12 12)`}
            d="M12 2v20M8.5 4.5 12 8l3.5-3.5M8.5 19.5 12 16l3.5 3.5" />)}
        </g>
      </svg>)}
    </div>
  )
}
