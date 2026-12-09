import { useMemo } from 'react'
import {
  barcodeBars,
  formatDecimal,
  moodVar,
  monthName,
  peakMonth,
  resolveTemplate,
} from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

function Teeth({ flip = false }) {
  const teeth = 28
  const points = ['0,6']
  for (let i = 0; i < teeth; i += 1) {
    points.push(`${(i + 0.5) * (100 / teeth)},0`, `${(i + 1) * (100 / teeth)},6`)
  }
  return (
    <svg
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      className={`block h-2 w-full ${flip ? 'rotate-180' : ''}`}
      style={{ color: 'rgb(var(--receipt-paper))' }}
      aria-hidden="true"
    >
      <polygon points={points.join(' ')} fill="currentColor" />
    </svg>
  )
}

export default function ReceiptSlide({ data, slide }) {
  const { t, language, ui, tag } = useWrappedText()
  const receipt = data.receipt
  const peak = peakMonth(receipt)
  const maxDays = Math.max(1, ...receipt.map((month) => month.entry_count))
  const bars = useMemo(() => barcodeBars(receipt), [receipt])
  const barUnits = bars.reduce((sum, bar) => sum + bar.width + 1, 0)
  const archetype = data.archetype ? resolveTemplate(data.archetype, t, language) : ''
  let cursor = 0

  return (
    <SlideShell slide={slide} overline={ui('receipt.overline')}>
      <div className="wrapped-receipt flex min-h-0 flex-1 flex-col items-center">
        <div className="wrapped-receipt-print flex min-h-0 w-full max-w-[340px] flex-1 flex-col drop-shadow-[0_14px_24px_rgb(0_0_0/0.14)]">
          <Teeth />
          <div
            data-scrollable="true"
            tabIndex={0}
            aria-label={ui('receipt.overline')}
            className="wrapped-stage-scroll wrapped-mono min-h-0 flex-1 touch-pan-y overflow-y-auto px-4 pb-4 text-on-surface"
            style={{ background: 'rgb(var(--receipt-paper))' }}
          >
            <header className="pt-2 text-center">
              <p className="text-[13px] font-bold tracking-[0.22em]">Moodila</p>
              <p className="mt-1 text-[10px] tracking-wide text-on-surface-variant">{ui('receipt.period', { year: data.year })}</p>
            </header>
            <hr className="my-3 border-t border-dashed border-outline-variant" />

            <div className="flex h-20 items-end gap-1" role="img" aria-label={ui('receipt.overline')}>
              {receipt.map((month, i) => {
                const isPeak = peak && month.month === peak.month
                const height = month.entry_count > 0 ? Math.max(10, (month.entry_count / maxDays) * 100) : 6
                return (
                  <div key={month.month} className="relative flex h-full flex-1 flex-col items-center justify-end">
                    {isPeak && <span className="mb-0.5 text-[10px] font-bold tabular-nums">{month.entry_count}</span>}
                    <span
                      className="wrapped-grow-y w-full rounded-full"
                      style={{
                        height: `${height}%`,
                        background: month.avg_mood == null ? 'rgb(var(--color-surface-container-highest))' : `rgb(${moodVar(month.avg_mood)})`,
                        opacity: month.entry_count === 0 ? 1 : isPeak ? 1 : 0.62,
                        '--d': `${350 + i * 35}ms`,
                      }}
                    />
                  </div>
                )
              })}
            </div>
            <div className="mt-1 flex gap-1" aria-hidden="true">
              {receipt.map((month) => (
                <span
                  key={month.month}
                  className={`flex-1 text-center text-[9px] uppercase ${peak && month.month === peak.month ? 'font-bold text-on-surface' : 'text-on-surface-variant'}`}
                >
                  {monthName(month.month, language, 'narrow')}
                </span>
              ))}
            </div>
            {peak && (
              <p className="mt-1 text-center text-[10px] uppercase tracking-widest text-on-surface-variant">
                {ui('receipt.peak')}: {monthName(peak.month, language)}
              </p>
            )}
            <hr className="my-3 border-t border-dashed border-outline-variant" />

            <table className="w-full table-fixed border-collapse text-[11px]">
              <thead>
                <tr className="text-left text-[9px] uppercase tracking-wider text-on-surface-variant">
                  <th className="w-[44%] pb-1 font-bold">{ui('receipt.colMonth')}</th>
                  <th className="w-[14%] pb-1 text-right font-bold">{ui('receipt.colDays')}</th>
                  <th className="w-[16%] pb-1 text-right font-bold">{ui('receipt.colAvg')}</th>
                  <th className="pb-1 pl-2 font-bold">{ui('receipt.colTag')}</th>
                </tr>
              </thead>
              <tbody>
                {receipt.map((month, i) => {
                  const empty = month.entry_count === 0
                  return (
                    <tr
                      key={month.month}
                      className={`wrapped-rise ${empty ? 'text-on-surface-variant/60' : ''}`}
                      style={{ '--d': `${780 + i * 30}ms` }}
                    >
                      <td className="py-[3px]">
                        <span
                          className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                          style={{ background: month.avg_mood == null ? 'rgb(var(--color-outline-variant))' : `rgb(${moodVar(month.avg_mood)})` }}
                          aria-hidden="true"
                        />
                        <span className="uppercase">{monthName(month.month, language, 'short')}</span>
                      </td>
                      <td className="py-[3px] text-right tabular-nums">{empty ? '—' : month.entry_count}</td>
                      <td className="py-[3px] text-right tabular-nums">{empty || month.avg_mood == null ? '—' : formatDecimal(month.avg_mood, language)}</td>
                      <td className="truncate py-[3px] pl-2 text-on-surface-variant">{month.top_tag ? tag(month.top_tag) : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <hr className="my-3 border-t border-dashed border-outline-variant" />

            <dl className="space-y-1 text-[11px] font-bold uppercase tracking-wide">
              <div className="flex justify-between gap-3">
                <dt>{ui('receipt.totalDays')}</dt>
                <dd className="tabular-nums">{data.numbers.entry_count}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>{ui('receipt.totalAvg')}</dt>
                <dd className="tabular-nums">{formatDecimal(data.numbers.avg_mood, language)}</dd>
              </div>
              {archetype && (
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0">{ui('receipt.totalArchetype')}</dt>
                  <dd className="truncate text-right">{archetype}</dd>
                </div>
              )}
            </dl>

            <svg viewBox={`0 0 ${barUnits} 30`} preserveAspectRatio="none" className="mt-4 h-9 w-full" role="img" aria-label={ui('receipt.thanks')}>
              {bars.map((bar, i) => {
                const x = cursor
                cursor += bar.width + 1
                if (bar.gap) return null
                return (
                  <rect
                    key={i}
                    x={x}
                    width={bar.width}
                    height="30"
                    fill={bar.mood ? `rgb(${moodVar(bar.mood)})` : 'rgb(var(--color-on-surface-variant))'}
                    opacity={bar.alpha}
                  />
                )
              })}
            </svg>
            <p className="mt-2 text-center text-[10px] font-bold uppercase tracking-[0.22em] text-on-surface-variant">
              {ui('receipt.thanks')}
            </p>
          </div>
          <Teeth flip />
        </div>
      </div>
    </SlideShell>
  )
}
