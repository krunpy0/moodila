import { getTagSemanticIcon } from '../../../utils/moods'
import { haptics } from '../../../utils/haptics'
import { formatDecimal, MONTH_IDS, quizOptionLabel } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

export default function QuizSlide({ data, slide, ctx }) {
  const { t, language, ui, unit } = useWrappedText()
  const quiz = data.quiz
  const { answer, setAnswer } = ctx.quiz
  const answered = answer != null
  const isMonth = quiz.template_key === 'wrapped.quiz.best_month'
  const correct = quiz.correct_answer
  const question = t(quiz.template_key, { year: String(data.year) })

  const facts = (() => {
    if (isMonth) {
      const index = MONTH_IDS.indexOf(correct) + 1
      const month = (data.receipt || []).find((item) => item.month === index)
      return month?.avg_mood != null ? ui('quiz.monthAvg', { avg: formatDecimal(month.avg_mood, language) }) : ''
    }
    const tag = (data.tags?.top || []).find((item) => item.tag.toLowerCase() === correct.toLowerCase())
    return tag ? ui('quiz.countDays', { daysText: unit('days', tag.entry_count) }) : ''
  })()

  const choose = (option) => {
    if (answered) return
    setAnswer(option)
    if (data.gentle_tone) haptics.selection()
    else if (option === correct) haptics.success()
    else haptics.impact()
  }

  return (
    <SlideShell slide={slide} overline={ui('quiz.overline')}>
      <h2 className="wrapped-display text-[clamp(24px,7.6vw,30px)] font-medium leading-tight">
        <span className="wrapped-line">
          <span>{question}</span>
        </span>
      </h2>

      <ul className="flex flex-col gap-2" data-interactive="true">
        {quiz.options.map((option, i) => {
          const label = quizOptionLabel(quiz, option, t, language)
          const isCorrect = option === correct
          const chosen = answer === option
          let state = 'idle'
          if (answered) state = isCorrect ? 'correct' : chosen ? 'miss' : 'rest'
          const styles = {
            idle: 'wrapped-paper border-outline-variant/25 shadow-subtle active:scale-[0.98]',
            correct: data.gentle_tone
              ? 'bg-secondary-container text-on-secondary-container border-secondary'
              : 'bg-mood-rad-container text-on-mood-rad-container border-mood-rad scale-[1.02]',
            miss: 'wrapped-paper border-outline',
            rest: 'wrapped-paper border-outline-variant/25 opacity-40 scale-[0.98]',
          }[state]
          return (
            <li key={option} className="wrapped-rise" style={{ '--d': `${160 + i * 70}ms` }}>
              <button
                type="button"
                data-interactive="true"
                disabled={answered}
                onClick={() => choose(option)}
                className={`flex min-h-[56px] w-full items-center gap-3 rounded-md border px-4 text-left text-body-md font-semibold transition-all duration-normal ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${styles}`}
              >
                <span className="text-[20px]" aria-hidden="true">
                  {isMonth ? (
                    <span className="material-symbols-outlined text-[22px]">calendar_month</span>
                  ) : (
                    getTagSemanticIcon(option)
                  )}
                </span>
                <span className="min-w-0 flex-1 break-words">{label}</span>
                {state === 'correct' && (
                  <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
                    check_circle
                  </span>
                )}
                {state === 'miss' && <span className="text-label-sm opacity-70">{ui('quiz.answered')}</span>}
              </button>
            </li>
          )
        })}
      </ul>

      <div className="mt-auto min-h-[56px]" aria-live="polite">
        {answered ? (
          <div className="wrapped-rise">
            <p className="wrapped-display text-headline-md font-medium">
              {answer === correct
                ? ui('quiz.correct')
                : ui('quiz.miss', { answer: quizOptionLabel(quiz, correct, t, language) })}
            </p>
            {facts && <p className="text-body-sm opacity-75">{facts}</p>}
          </div>
        ) : (
          <button
            type="button"
            data-interactive="true"
            onClick={() => ctx.next()}
            className="min-h-[44px] text-label-sm opacity-60 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full px-2"
          >
            {ui('skip')}
          </button>
        )}
      </div>
    </SlideShell>
  )
}
