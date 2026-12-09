import { useEffect, useMemo, useRef, useState } from 'react'
import { useNotifications } from '../../Notifications'
import { haptics } from '../../../utils/haptics'
import {
  availableTemplates,
  buildShareModel,
  canvasToBlob,
  CANVAS_FORMATS,
  readThemePalette,
  renderWrappedCard,
  shareFileName,
} from '../../../utils/wrappedCanvas'
import { SlideShell, useWrappedText } from './shared'

function Segmented({ label, options, value, onChange, getLabel }) {
  return (
    <div role="group" aria-label={label} data-interactive="true" className="flex gap-1 rounded-full bg-surface-container-low p-1 text-on-surface">
      {options.map((option) => {
        const active = option === value
        return (
          <button
            key={option}
            type="button"
            data-interactive="true"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={`min-h-[44px] flex-1 rounded-full px-3 text-label-md transition-all duration-fast ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              active ? 'bg-surface-container-lowest font-bold shadow-subtle' : 'text-on-surface-variant'
            }`}
          >
            {getLabel(option)}
          </button>
        )
      })}
    </div>
  )
}

export default function ShareSlide({ data, slide, ctx }) {
  const { t, language, ui } = useWrappedText()
  const { notify } = useNotifications()
  const templates = useMemo(() => availableTemplates(data), [data])
  const [template, setTemplate] = useState(templates.includes(ctx.shareTemplate) ? ctx.shareTemplate : 'summary')
  const [format, setFormat] = useState('stories')
  const [privacy, setPrivacy] = useState(false)
  const [rendered, setRendered] = useState(null)
  const [exporting, setExporting] = useState(false)
  const canvasRef = useRef(null)
  const size = CANVAS_FORMATS[format]

  const model = useMemo(() => buildShareModel({ data, t, language, privacy }), [data, t, language, privacy])
  const request = useMemo(() => ({ model, template, format }), [model, template, format])
  const busy = rendered?.request !== request
  const ready = !busy && rendered.ok

  useEffect(() => {
    let cancelled = false
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const buffer = document.createElement('canvas')
    renderWrappedCard(buffer, { ...request, palette: readThemePalette() })
      .then(() => {
        if (cancelled) return
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Canvas preview unavailable')
        context.clearRect(0, 0, canvas.width, canvas.height)
        context.drawImage(buffer, 0, 0)
        setRendered({ request, ok: true })
      })
      .catch(() => {
        if (!cancelled) setRendered({ request, ok: false })
      })
    return () => {
      cancelled = true
    }
  }, [request])

  const download = (blob, name) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const exportCard = async (mode) => {
    const canvas = canvasRef.current
    if (!canvas || !ready || exporting) return
    haptics.impact()
    setExporting(true)
    try {
      const blob = await canvasToBlob(canvas)
      const name = shareFileName(data.year, template, format)
      const file = new File([blob], name, { type: 'image/png' })
      if (mode === 'share' && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: model.title })
          haptics.success()
          notify(ui('share.shared'))
        } catch (error) {
          if (error?.name !== 'AbortError') {
            download(blob, name)
            notify(ui('share.saved'))
          }
        }
      } else {
        download(blob, name)
        haptics.success()
        notify(ui('share.saved'))
      }
    } catch {
      haptics.error()
      notify(ui('share.failed'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const choose = (setter) => (value) => {
    haptics.selection()
    setter(value)
  }

  return (
    <SlideShell slide={slide} overline={ui('share.overline')}>
      <div data-scrollable="true" className="wrapped-stage-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-1">
        <div className="flex h-[clamp(170px,36dvh,340px)] shrink-0 items-center justify-center">
          <canvas
            ref={canvasRef}
            width={size.width}
            height={size.height}
            role="img"
            aria-label={ui('share.preview')}
            aria-busy={busy}
            className={`max-h-full max-w-full rounded-lg object-contain shadow-floating ${ready ? '' : 'invisible'}`}
            style={{ aspectRatio: `${size.width} / ${size.height}`, height: '100%' }}
          />
        </div>
        {!busy && !ready && <p role="alert" className="text-body-sm">{ui('share.failed')}</p>}

        {templates.length > 1 && (
          <Segmented
            label={ui('share.template')}
            options={templates}
            value={template}
            onChange={choose(setTemplate)}
            getLabel={(id) => ui(`share.templates.${id}`)}
          />
        )}
        <Segmented
          label={ui('share.format')}
          options={Object.keys(CANVAS_FORMATS)}
          value={format}
          onChange={choose(setFormat)}
          getLabel={(id) => ui(`share.formats.${id}`)}
        />

        <button
          type="button"
          role="switch"
          aria-checked={privacy}
          data-interactive="true"
          onClick={() => {
            haptics.selection()
            setPrivacy((value) => !value)
          }}
          className="wrapped-glass flex min-h-[44px] items-center gap-3 rounded-full px-4 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{privacy ? 'lock' : 'lock_open'}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-label-lg font-semibold">{ui('share.privacy')}</span>
            <span className="block text-label-sm opacity-70">{ui('share.privacyHint')}</span>
          </span>
          <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${privacy ? 'bg-primary' : 'bg-surface-container-highest'}`} aria-hidden="true">
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-subtle transition-all duration-fast ${privacy ? 'left-[18px]' : 'left-0.5'}`} />
          </span>
        </button>
      </div>

      <div className="flex gap-2" data-interactive="true">
        <button
          type="button"
          data-interactive="true"
          disabled={!ready || exporting}
          onClick={() => exportCard('share')}
          className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-label-lg font-semibold text-on-primary shadow-subtle transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-disabled"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">ios_share</span>
          {ui('share.shareBtn')}
        </button>
        <button
          type="button"
          data-interactive="true"
          disabled={!ready || exporting}
          onClick={() => exportCard('save')}
          aria-label={ui('share.saveBtn')}
          title={ui('share.saveBtn')}
          className="wrapped-glass flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-disabled"
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">download</span>
        </button>
        <button
          type="button"
          data-interactive="true"
          onClick={() => ctx.openHub()}
          aria-label={ui('openHub')}
          title={ui('openHub')}
          className="wrapped-glass flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">grid_view</span>
        </button>
      </div>
    </SlideShell>
  )
}
