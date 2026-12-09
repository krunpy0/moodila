import { memo, useMemo } from 'react'
import { topoField } from '../../utils/wrappedTopo'

const LAYER_DELAYS = ['0s', '-5s', '-11s']

/** Soft watercolor orbs, drifting topographic contours and a paper grain. */
function WrappedBackdrop({ seed = 1, layers = 3, orbs = true, grain = true }) {
  const field = useMemo(() => topoField(400, 800, seed, layers), [seed, layers])
  return (
    <div className="wrapped-backdrop" aria-hidden="true">
      {orbs && (
        <>
          <span
            className="wrapped-orb"
            style={{ top: '-18%', left: '-22%', background: 'rgb(var(--slide-accent))' }}
          />
          <span
            className="wrapped-orb"
            style={{
              bottom: '-20%',
              right: '-26%',
              background: 'rgb(var(--slide-orb-2, var(--color-primary)))',
              animationDelay: '-6s',
              animationDuration: '17s',
            }}
          />
        </>
      )}
      {field.map((rings, layer) => (
        <svg
          key={layer}
          className="wrapped-topo-layer"
          viewBox="0 0 400 800"
          preserveAspectRatio="xMidYMid slice"
          style={{ animationDelay: LAYER_DELAYS[layer % LAYER_DELAYS.length] }}
        >
          {rings.map((d, i) => (
            <path key={i} d={d} opacity={0.55 + 0.45 * ((i + layer) % 3) / 2} />
          ))}
        </svg>
      ))}
      {grain && <span className="wrapped-grain" />}
    </div>
  )
}

export default memo(WrappedBackdrop)
