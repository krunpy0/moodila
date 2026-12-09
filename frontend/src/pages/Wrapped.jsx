import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useWrappedQuery } from '../api/queries'
import ErrorNotice from '../components/ErrorNotice'
import WrappedBackdrop from '../components/wrapped/WrappedBackdrop'
import { WrappedButton } from '../components/wrapped/WrappedControls'
import WrappedHub from '../components/wrapped/WrappedHub'
import WrappedStory from '../components/wrapped/WrappedStory'
import InsufficientDataView from '../components/wrapped/slides/InsufficientDataView'
import { useWrappedText } from '../components/wrapped/slides/shared'
import { haptics } from '../utils/haptics'
import { safeNavigateBack } from '../utils/navigation'
import { buildSlides, dominantMood, moodTriplet, shareTemplateFor, slideIndexById } from '../utils/wrappedModel'
import '../components/wrapped/wrapped.css'

export default function Wrapped() {
  const { year: param } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const year = /^\d{4}$/.test(param) ? Number(param) : 0
  const valid = year >= 2020
  const query = useWrappedQuery(year, undefined, valid)
  const data = query.data?.year === year ? query.data : undefined
  const { ui } = useWrappedText()
  const onClose = () => safeNavigateBack(navigate, '/stats')
  const onYearChange = (nextYear) => {
    haptics.selection()
    navigate(`/wrapped/${nextYear}`, { replace: true, state: { wrappedHub: true } })
  }

  useEffect(() => {
    const { style } = document.body
    const overscroll = style.overscrollBehavior
    style.overscrollBehavior = 'none'
    return () => { style.overscrollBehavior = overscroll }
  }, [])

  const unavailable = !valid || query.error?.status === 404 || query.error?.status === 400
  return (
    <main
      className="wrapped-root bg-background text-on-surface"
      data-gentle={data?.gentle_tone ?? false}
      style={{ '--wrapped-accent': `var(${moodTriplet(dominantMood(data))})` }}
    >
      {unavailable || !data ? (
        <div className="wrapped-story-grid">
          <section className="wrapped-stage wrapped-slide wrapped-f-b">
            <WrappedBackdrop seed={year} />
            <header className="flex justify-end">
              <WrappedButton icon="close" label={ui('close')} onClick={onClose} />
            </header>
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
              {unavailable ? (
                <h1 className="wrapped-display text-headline-md">{ui('unavailable')}</h1>
              ) : query.isError ? (
                <>
                  <h1 className="wrapped-display text-headline-md">{ui('loadError')}</h1>
                  <ErrorNotice error={query.error} onRetry={query.refetch} retrying={query.isFetching} />
                </>
              ) : (
                <>
                  <p className="wrapped-display text-headline-md" role="status">{ui('loading', { year })}</p>
                  <div aria-hidden="true" className="wrapped-breathe h-0.5 w-24 rounded-full bg-primary/60" />
                </>
              )}
            </div>
          </section>
        </div>
      ) : data.mode === 'insufficient_data' ? (
        <div className="wrapped-story-grid">
          <div className="wrapped-stage wrapped-slide wrapped-f-b wrapped-stage-empty">
            <InsufficientDataView data={data} onClose={onClose} onYearChange={onYearChange} />
          </div>
        </div>
      ) : (
        <Recap key={year} data={data} startInHub={Boolean(state?.wrappedHub)} onClose={onClose} onYearChange={onYearChange} />
      )}
    </main>
  )
}

function Recap({ data, startInHub, onClose, onYearChange }) {
  const [hub, setHub] = useState(startInHub)
  const [activeId, setActiveId] = useState('opener')
  const [direction, setDirection] = useState('next')
  const [paused, setPaused] = useState(false)
  const [answer, setAnswer] = useState(null)
  const [shareTemplate, setShareTemplate] = useState('summary')
  const [compareYear, setCompareYear] = useState(null)
  const comparison = useWrappedQuery(data.year, compareYear, Boolean(compareYear))
  const slides = buildSlides(data)
  const index = Math.max(0, slideIndexById(slides, activeId))
  const comparedData = comparison.data?.time_machine?.available
    ? { ...data, time_machine: comparison.data.time_machine }
    : data

  function openSlide(id, resume = false) {
    const target = slideIndexById(slides, id)
    if (target === -1) return
    haptics.selection()
    setDirection(target < index && id !== 'opener' ? 'prev' : 'next')
    setActiveId(id)
    if (id === 'opener') setAnswer(null)
    if (resume || id === 'opener') setPaused(false)
    setHub(false)
  }

  function openHub() {
    haptics.selection()
    setHub(true)
  }

  function onStep(amount) {
    const last = slides.length - 1
    if (amount > 0 && index === last) return openSlide('opener')
    const next = slides[index + amount]
    if (next) openSlide(next.id)
  }

  if (hub) {
    return (
      <div className="h-full" onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}>
        <WrappedHub
          data={comparedData}
          slides={slides}
          onClose={onClose}
          onYearChange={onYearChange}
          onBack={() => setHub(false)}
          onOpen={(id) => {
            if (id === 'share') setShareTemplate('summary')
            openSlide(id, true)
          }}
        />
      </div>
    )
  }

  return (
    <WrappedStory
      data={comparedData}
      slides={slides}
      index={index}
      direction={direction}
      onStep={onStep}
      onClose={onClose}
      onShare={(id) => {
        setShareTemplate(shareTemplateFor(id))
        openSlide('share')
      }}
      onReceipt={() => openSlide('receipt')}
      ctx={{
        paused,
        pause: () => setPaused(true),
        togglePause: () => {
          haptics.selection()
          setPaused((value) => !value)
        },
        openHub,
        quiz: { answer, setAnswer },
        shareTemplate,
        timeMachine: {
          pending: Boolean(compareYear && comparison.isFetching),
          error: compareYear ? comparison.error : null,
          retry: comparison.refetch,
          setCompareYear,
        },
      }}
    />
  )
}
