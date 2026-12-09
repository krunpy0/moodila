import { emblemPaths } from '../../utils/wrappedEmblems'

/** Flat editorial emblem. `templateKey` is the server template key (archetype or openness). */
export default function WrappedEmblem({ templateKey, size = 64, className = '', strokeWidth = 1.75 }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {emblemPaths(templateKey).map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  )
}

/** Medal: double thin ring on a paper surface with a slow-turning halo. */
export function EmblemMedal({ templateKey, size = 128, spin = true }) {
  return (
    <div className="relative flex items-center justify-center wrapped-stamp-in" style={{ width: size, height: size }}>
      <span
        className={`absolute -inset-3 rounded-full border border-dashed border-current opacity-25 ${spin ? 'wrapped-spin-slow' : ''}`}
        aria-hidden="true"
      />
      <span
        className="absolute inset-0 rounded-full wrapped-paper shadow-floating border border-outline-variant/25"
        aria-hidden="true"
      />
      <span className="absolute inset-2 rounded-full border border-current opacity-30 wrapped-accent" aria-hidden="true" />
      <WrappedEmblem templateKey={templateKey} size={size * 0.56} className="wrapped-accent relative" />
    </div>
  )
}
