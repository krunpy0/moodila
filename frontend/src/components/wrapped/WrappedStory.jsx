import { useEffect, useRef, useState } from 'react'
import AppLogo from '../AppLogo'
import { isInteractiveTarget, QUIZ_REVEAL_DURATION } from '../../utils/wrappedModel'
import WrappedContours from './WrappedContours'
import { WrappedButton, WrappedIcon } from './WrappedControls'
import WrappedGestureSurface from './WrappedGestureSurface'
import ArchetypeSlide from './slides/ArchetypeSlide'
import BookSlide from './slides/BookSlide'
import EvolutionSlide from './slides/EvolutionSlide'
import IntroSlide from './slides/IntroSlide'
import NumbersSlide from './slides/NumbersSlide'
import OpenerSlide from './slides/OpenerSlide'
import OpennessSlide from './slides/OpennessSlide'
import PhotoMemoriesSlide from './slides/PhotoMemoriesSlide'
import QuizSlide from './slides/QuizSlide'
import ReceiptSlide from './slides/ReceiptSlide'
import ShareSlide from './slides/ShareSlide'
import SocialSlide from './slides/SocialSlide'
import StreakSlide from './slides/StreakSlide'
import TagsSlide from './slides/TagsSlide'
import TimeMachineSlide from './slides/TimeMachineSlide'
import { useWrappedText } from './slides/shared'

const SLIDES = {
  opener: OpenerSlide,
  intro: IntroSlide,
  numbers: NumbersSlide,
  streak: StreakSlide,
  quiz: QuizSlide,
  evolution: EvolutionSlide,
  photoMemories: PhotoMemoriesSlide,
  tags: TagsSlide,
  archetype: ArchetypeSlide,
  openness: OpennessSlide,
  social: SocialSlide,
  book: BookSlide,
  receipt: ReceiptSlide,
  timeMachine: TimeMachineSlide,
  share: ShareSlide,
}

export default function WrappedStory({ data, slides, index, direction, onStep, onClose, onShare, onReceipt, ctx }) {
  const { ui } = useWrappedText()
  const slide = slides[index]
  const Slide = SLIDES[slide.id]
  const stageRef = useRef(null)
  const [holding, setHolding] = useState(false)
  const [hideChrome, setHideChrome] = useState(false)
  const [backgrounded, setBackgrounded] = useState(() => document.hidden)
  const [reducedMotion, setReducedMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true })
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const syncMotion = () => setReducedMotion(motion.matches)
    const syncVisibility = () => setBackgrounded(document.hidden)
    motion.addEventListener('change', syncMotion)
    document.addEventListener('visibilitychange', syncVisibility)
    return () => {
      motion.removeEventListener('change', syncMotion)
      document.removeEventListener('visibilitychange', syncVisibility)
    }
  }, [])

  const answering = slide.id === 'quiz' && ctx.quiz.answer == null
  const duration = slide.id === 'quiz' && !answering ? QUIZ_REVEAL_DURATION : slide.duration
  const last = index === slides.length - 1
  const chapter = ui(`hub.tiles.${slide.id}`)
  const progress = ui('slideOf', { n: index + 1, total: slides.length })
  const canShare = !answering && slide.id !== 'share'
  const paused = holding || backgrounded || reducedMotion || ctx.paused

  function handleKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (isInteractiveTarget(event.target)) return
    const key = event.key.toLowerCase()
    if (!['arrowleft', 'arrowup', 'arrowright', 'arrowdown', ' ', 'h'].includes(key)) return
    event.preventDefault()
    if (key === 'h') ctx.openHub()
    else if (key === ' ') ctx.togglePause()
    else onStep(key === 'arrowleft' || key === 'arrowup' ? -1 : 1)
  }

  function setGesturePause(active, hidden) {
    setHolding(active)
    setHideChrome(hidden)
  }

  function step(amount) {
    setGesturePause(false, false)
    onStep(amount)
  }

  return (
    <div className="wrapped-story-grid" onKeyDown={handleKey}>
      <WrappedButton icon="arrow_back" label={ui('prev')} className="wrapped-side-control" disabled={index === 0} onClick={() => step(-1)} />
      <section
        ref={stageRef}
        tabIndex={-1}
        aria-label={ui('storyLabel', { year: data.year })}
        className={`wrapped-stage wrapped-slide ${slide.id === 'opener' ? 'wrapped-cover' : 'bg-background'}`}
      >
        {slide.id === 'opener' && (
          <WrappedContours className="bottom-0 -right-12 w-[min(95%,380px)]" />
        )}
        <header className="wrapped-chrome relative z-10" data-hidden={hideChrome}>
          <div className="flex gap-1" aria-hidden="true">
            {slides.map(({ id }, i) => (
              <div key={id} className="wrapped-progress-track h-[3px] min-w-0 flex-1 overflow-hidden rounded-full">
                {i < index && <div className="h-full bg-current" />}
                {i === index && (duration && !reducedMotion ? (
                  <div
                    key={`${id}-${duration}`}
                    className="wrapped-progress-fill h-full bg-current"
                    style={{ animationDuration: `${duration}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                    onAnimationEnd={(event) => {
                      if (event.animationName === 'wrappedProgressFill') step(1)
                    }}
                  />
                ) : <div className="h-full w-1/3 bg-current" />)}
              </div>
            ))}
          </div>
          <div className="mt-2 flex min-w-0 items-center gap-2">
            <AppLogo alt="" className="size-[18px]" />
            <div className="mr-auto min-w-0 leading-tight" aria-live="polite" aria-atomic="true">
              <p className="text-label-sm font-bold">Moodila · {data.year}</p>
              <p className="truncate text-label-sm opacity-80">{chapter}<span className="sr-only"> · {progress}</span></p>
            </div>
            {!reducedMotion && (
              <WrappedButton icon={ctx.paused ? 'play_arrow' : 'pause'} label={ui(ctx.paused ? 'play' : 'pause')} onClick={ctx.togglePause} disabled={!duration} />
            )}
            <WrappedButton icon="grid_view" label={ui('openHub')} onClick={ctx.openHub} />
            <WrappedButton icon="close" label={ui('close')} onClick={onClose} />
          </div>
        </header>

        <WrappedGestureSurface key={slide.id} direction={direction} onStep={step} onPause={setGesturePause}>
          <Slide data={data} slide={slide} ctx={{ ...ctx, next: () => step(1) }} />
        </WrappedGestureSurface>

        <footer className="wrapped-chrome relative z-10 grid grid-cols-[44px_1fr_44px] items-center gap-2" data-hidden={hideChrome}>
          <WrappedButton icon={last ? 'arrow_upward' : 'arrow_downward'} label={ui(last ? 'toStart' : 'next')} onClick={() => step(1)} />
          {canShare && (
            <button type="button" onClick={() => onShare(slide.id)} className="wrapped-control wrapped-primary-action col-start-2 justify-self-center gap-2 px-4 text-label-md font-semibold">
              <WrappedIcon name="ios_share" />
              {ui('shareAction')}
            </button>
          )}
          {slide.analytic && slides.some(({ id }) => id === 'receipt') && (
            <WrappedButton className="col-start-3" icon="receipt_long" label={ui('openReceipt')} onClick={onReceipt} />
          )}
        </footer>
      </section>
      <WrappedButton icon="arrow_forward" label={ui(last ? 'toStart' : 'next')} className="wrapped-side-control" onClick={() => step(1)} />
      <p className="wrapped-keyboard-hint text-label-sm text-on-surface-variant">{ui('keyboardHint')}</p>
    </div>
  )
}

