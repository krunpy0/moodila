/* Hallmark · designed-as-app · design-system: DESIGN.md */
import { useState, useEffect, useMemo, useRef, useId } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useStatsQuery, useTagStatsQuery } from "../api/queries";
import AppLayout from "../components/AppLayout";
import { WrappedArchive } from "../components/wrapped/WrappedDiscovery";
import ErrorNotice from "../components/ErrorNotice";
import MoodIcon from "../components/MoodIcon";
import { getMoodInfo, getLocalizedTag, getLocalizedInsightText } from "../utils/moods";
import { useLanguage } from "../context/LanguageContext";
import { StatsSkeleton } from "../components/skeleton/PageSkeletons";
import { safeNavigateBack } from "../utils/navigation";
import { getLocalDate } from "../api/client";
import { haptics } from "../utils/haptics";
import { calendarDateLink, parseCalendarDate, statsPointLink, statsSearchLink } from "../utils/calendarStats";

const CARD_SURFACE =
  "rounded-2xl lg:rounded-xxl bg-surface-container-lowest border border-outline-variant/20 p-md sm:p-lg shadow-card";
const DATA_LINK = "inline-flex min-h-11 items-center rounded-lg px-3 text-label-md font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
const STATS_SEARCH_STATE = { fromStats: true };

const moodBarColors = {
  5: "bg-mood-rad",
  4: "bg-mood-good",
  3: "bg-mood-meh",
  2: "bg-mood-bad",
  1: "bg-mood-awful",
};

export default function Stats() {
  const [params, setParams] = useSearchParams();
  const periodParam = params.get("period");
  const period = ["week", "year"].includes(periodParam) ? periodParam : "month";
  const [activeHeatmapDay, setActiveHeatmapDay] = useState(null);
  const navigate = useNavigate();
  const { t, language } = useLanguage();

  const { data: stats, isLoading, isError, error, refetch, isFetching } = useStatsQuery(period);

  const moodSeries = stats?.mood_series || [];
  const heatmapData = stats?.heatmap_data || [];
  const tagCorrelation = stats?.tag_correlation || [];
  const dayOfWeekAverages = stats?.day_of_week_averages || [];
  const moodDistribution = stats?.mood_distribution || [];
  const insights = stats?.insights || [];

  const highestTag = stats?.highest_tag;
  const lowestTag = stats?.lowest_tag;

  const heroMoodLevel = stats?.overall_avg_mood ? Math.round(stats.overall_avg_mood) : 3;
  const heroMoodInfo = getMoodInfo(heroMoodLevel, t);

  const validTags = tagCorrelation.filter((item) => item.has_enough_data);
  const hasEntries = stats?.total_entries > 0;

  return (
    <AppLayout>
      <main className="mx-auto min-h-screen w-full max-w-md md:max-w-2xl lg:max-w-5xl xl:max-w-6xl bg-background px-container-margin-mobile md:px-container-margin pt-md pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:py-lg lg:pb-12 text-on-surface">
        {/* Header & Period Switcher */}
        <header className="mb-lg flex flex-col gap-md sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-sm">
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                safeNavigateBack(navigate, "/home");
              }}
              aria-label={t("common.back")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-container-lowest text-on-surface-variant border border-outline-variant/20 shadow-subtle hover:bg-surface-container-low hover:text-on-surface active:scale-95 transition-all duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <h1 className="text-headline-xl-mobile md:text-headline-xl text-on-surface tracking-tight">
                {t("stats.title")}
              </h1>
              <p className="text-body-sm text-on-surface-variant mt-0.5">
                {t("stats.subtitle")}
              </p>
            </div>
          </div>

          <div
            className="flex w-full sm:w-auto gap-1 rounded-full bg-surface-container-low p-1 border border-outline-variant/20"
            role="group"
            aria-label={t("stats.periodLabel")}
          >
            {["week", "month", "year"].map((p) => {
              const active = period === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setParams((current) => {
                      const next = new URLSearchParams(current);
                      next.set("period", p);
                      return next;
                    }, { replace: true });
                    setActiveHeatmapDay(null);
                  }}
                  aria-pressed={active}
                  className={`flex-1 sm:flex-initial min-h-[40px] sm:min-h-[38px] px-4 sm:px-5 rounded-full text-label-md whitespace-nowrap transition-all duration-fast ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? "bg-surface-container-lowest text-on-surface font-bold shadow-subtle"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {t("stats.periods." + p)}
                </button>
              );
            })}
          </div>
        </header>

        <WrappedArchive className={`mb-md lg:mb-lg ${CARD_SURFACE}`} />

        {isLoading ? (
          <StatsSkeleton />
        ) : isError ? (
          <ErrorNotice error={error} onRetry={() => refetch()} retrying={isFetching} />
        ) : (
          <div className="space-y-md lg:space-y-lg">
            {/* Mood Dynamics Hero Card */}
            <section className={`winter-snow ${CARD_SURFACE}`} aria-labelledby="stats-dynamics-title">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <h2 id="stats-dynamics-title" className="text-headline-sm text-on-surface">
                  {t("stats.moodDynamics")}
                </h2>
                {hasEntries && (
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-low border border-outline-variant/15 px-3 py-1 text-label-sm text-on-surface-variant tabular-nums">
                    <span>{t("stats.totalEntries")}:</span>
                    <strong className="font-bold text-on-surface">{stats.total_entries}</strong>
                  </p>
                )}
              </div>

              {hasEntries ? (
                <>
                  <div className="mt-md flex flex-wrap items-center gap-sm sm:gap-md rounded-xl bg-surface-container-low/80 border border-outline-variant/15 px-md py-sm">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${heroMoodInfo.bg} ${heroMoodInfo.color}`}
                    >
                      <MoodIcon mood={heroMoodLevel} className="text-[28px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-label-sm text-on-surface-variant">{t("stats.avgMood")}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <strong className="text-headline-lg sm:text-headline-xl font-bold text-on-surface tabular-nums leading-none">
                          {Number(stats.overall_avg_mood).toLocaleString(language, {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          })}
                        </strong>
                        <span className="text-body-sm text-on-surface-variant">/ 5</span>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-label-sm font-semibold ${heroMoodInfo.bg} ${heroMoodInfo.onContainer}`}
                        >
                          {heroMoodInfo.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  <MoodLineChart series={moodSeries} t={t} />
                  <p className="mt-xs text-body-sm text-on-surface-variant">{t("stats.chartNote")}</p>
                </>
              ) : (
                <div className="flex flex-col items-center py-xl text-center">
                  <div className="mb-md flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-primary">
                    <span aria-hidden="true" className="material-symbols-outlined text-[28px]">
                      insights
                    </span>
                  </div>
                  <p className="text-headline-sm text-on-surface">{t("stats.noData")}</p>
                  <p className="mt-xs max-w-sm text-body-sm text-on-surface-variant">
                    {t("stats.noStatsData")}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      navigate("/entries/new");
                    }}
                    className="mt-lg inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-lg text-label-lg text-on-primary shadow-subtle hover:opacity-95 active:scale-[0.98] transition-all duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container-lowest"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                      add
                    </span>
                    {t("stats.addEntry")}
                  </button>
                </div>
              )}
            </section>

            {/* Observations / Insights */}
            {insights.length > 0 && (
              <section className={CARD_SURFACE} aria-labelledby="stats-observations-title">
                <h2 id="stats-observations-title" className="text-headline-sm text-on-surface">
                  {t("stats.insightsTitle")}
                </h2>
                <ul className="mt-md grid grid-cols-1 md:grid-cols-2 gap-sm">
                  {insights.map((insight, idx) => {
                    const key = insight.template_key || insight.templateKey || insight.id || "";
                    const direction = key.includes("lower")
                      ? "lower"
                      : key.includes("higher")
                      ? "higher"
                      : null;
                    const subject = insight.params?.tag
                      ? `#${getLocalizedTag(insight.params.tag, t)}`
                      : insight.params?.day
                      ? t("stats.observationDay", {
                          day: t(`stats.insights.daysPlural.${insight.params.day}`),
                        })
                      : null;

                    return (
                      <li
                        key={insight.id || idx}
                        className="flex flex-col justify-between gap-xs rounded-xl bg-surface-container-low border border-outline-variant/15 p-md"
                      >
                        {subject && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-label-lg font-bold text-on-surface break-words">
                              {subject}
                            </strong>
                            {direction && insight.params?.diff != null && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-label-sm font-semibold tabular-nums shrink-0 ${
                                  direction === "higher"
                                    ? "bg-mood-rad-container text-on-mood-rad-container"
                                    : "bg-mood-bad-container text-on-mood-bad-container"
                                }`}
                              >
                                {direction === "lower" ? "−" : "+"}
                                {insight.params.diff}{" "}
                                <span className="font-medium">
                                  {t(`stats.${direction}ThanAverage`)}
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-body-sm text-on-surface-variant leading-relaxed">
                          {getLocalizedInsightText(insight, t)}
                        </p>
                        {insight.params?.tag && (
                          <Link className={DATA_LINK + " self-start -ml-3"} state={STATS_SEARCH_STATE}
                            to={statsSearchLink({ tag: insight.params.tag })}
                            aria-label={t("stats.tagEntries", { tag: getLocalizedTag(insight.params.tag, t) })}>
                            {t("stats.viewEntries")}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Mood Distribution & Day-of-Week Pattern */}
            {hasEntries && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-md lg:gap-lg">
                <section className={CARD_SURFACE} aria-labelledby="stats-distribution-title">
                  <h2 id="stats-distribution-title" className="text-headline-sm text-on-surface">
                    {t("stats.moodDistribution")}
                  </h2>
                  <div className="mt-md space-y-sm">
                    {[5, 4, 3, 2, 1].map((level) => {
                      const dist = moodDistribution.find((d) => d.mood === level) || {
                        count: 0,
                        percentage: 0,
                      };
                      const moodInfo = getMoodInfo(level, t);
                      return (
                        <div key={level} className="flex items-center gap-sm">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${moodInfo.bg}`}
                          >
                            <MoodIcon mood={level} className="text-[20px]" />
                          </span>
                          <span className="w-[72px] sm:w-20 shrink-0 text-body-sm font-medium text-on-surface truncate">
                            {moodInfo.label}
                          </span>
                          <div
                            className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-container-high"
                            aria-hidden="true"
                          >
                            <div
                              style={{ width: `${dist.percentage}%` }}
                              className={`h-full rounded-full transition-[width] duration-slow ease-standard ${moodBarColors[level]}`}
                            />
                          </div>
                          <span className="w-[74px] shrink-0 text-right text-body-sm font-semibold text-on-surface tabular-nums whitespace-nowrap">
                            {dist.percentage}%{" "}
                            <span className="font-normal text-on-surface-variant">
                              ({dist.count})
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section
                  className={`${CARD_SURFACE} flex flex-col justify-between`}
                  aria-labelledby="stats-weekdays-title"
                >
                  <h2 id="stats-weekdays-title" className="text-headline-sm text-on-surface">
                    {t("stats.dayOfWeekPattern")}
                  </h2>
                  <DayOfWeekBarChart data={dayOfWeekAverages} language={language} />
                </section>
              </div>
            )}

            {/* Tag Correlation */}
            <section className={CARD_SURFACE} aria-labelledby="stats-tags-title">
              <h2 id="stats-tags-title" className="text-headline-sm text-on-surface">
                {t("stats.tagCorrelation")}
              </h2>
              <p className="mt-1 text-body-sm text-on-surface-variant">{t("stats.tagNote")}</p>
              {(tagCorrelation.length > 0 || params.get("tag")) && <TagDetails tags={tagCorrelation} params={params} setParams={setParams} />}

              {(highestTag || lowestTag) && (
                <dl className="mt-md grid grid-cols-1 sm:grid-cols-2 gap-sm">
                  {[
                    [highestTag, "highestMoodTag"],
                    [lowestTag, "lowestMoodTag"],
                  ].map(([tag, label]) => {
                    if (!tag) return null;
                    const tagMoodLevel = Math.round(tag.avg_mood);
                    const tagMood = getMoodInfo(tagMoodLevel, t);
                    return (
                      <div
                        key={label}
                        className="flex items-center justify-between gap-sm rounded-xl bg-surface-container-low border border-outline-variant/15 p-md"
                      >
                        <div className="flex items-center gap-sm min-w-0">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tagMood.bg}`}
                          >
                            <MoodIcon mood={tagMoodLevel} className="text-[22px]" />
                          </span>
                          <div className="min-w-0">
                            <dt className="text-label-sm text-on-surface-variant">
                              {t("stats." + label)}
                            </dt>
                            <dd className="text-body-md font-bold text-on-surface break-words">
                              #{getLocalizedTag(tag.tag, t)}
                            </dd>
                          </div>
                        </div>
                        <strong className="shrink-0 text-headline-md font-bold text-primary tabular-nums whitespace-nowrap">
                          {Number(tag.avg_mood).toFixed(1)}
                          <span className="text-body-sm font-normal text-on-surface-variant">
                            {" "}
                            / 5
                          </span>
                        </strong>
                      </div>
                    );
                  })}
                </dl>
              )}

              <p className="mt-md text-body-sm text-on-surface-variant">
                {t("stats.minTagDataNote")}
              </p>

              {validTags.length === 0 ? (
                <p className="py-md text-body-sm text-on-surface-variant">
                  {t("stats.insufficientData")}
                </p>
              ) : (
                <div className="mt-sm grid grid-cols-1 md:grid-cols-2 gap-sm">
                  {validTags.map((item) => {
                    const tagMoodLevel = Math.round(item.avg_mood);
                    const tagMood = getMoodInfo(tagMoodLevel, t);
                    return (
                      <div
                        key={item.tag}
                        className="rounded-xl bg-surface-container-low/70 border border-outline-variant/15 p-sm sm:p-md space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-sm">
                          <div className="flex items-center gap-xs min-w-0">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tagMood.bg}`}
                            >
                              <MoodIcon mood={tagMoodLevel} className="text-[19px]" />
                            </span>
                            <strong className="text-body-md font-semibold text-on-surface break-words">
                              #{getLocalizedTag(item.tag, t)}
                            </strong>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <strong className="block text-label-lg font-bold text-on-surface">
                              {Number(item.avg_mood).toFixed(1)}
                              <span className="text-body-sm font-normal text-on-surface-variant">
                                {" "}
                                / 5
                              </span>
                            </strong>
                            <span className="block text-label-sm text-on-surface-variant">
                              {t("stats.totalEntries")}: {item.entry_count}
                            </span>
                          </div>
                        </div>
                        <div
                          className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high"
                          aria-hidden="true"
                        >
                          <div
                            className={`h-full rounded-full ${moodBarColors[tagMoodLevel]}`}
                            style={{ width: `${(item.avg_mood / 5) * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Annual Mood Heatmap */}
            <section className={CARD_SURFACE} aria-labelledby="stats-calendar-title">
              <h2 id="stats-calendar-title" className="text-headline-sm text-on-surface">
                {t("stats.annualHeatmap")}
              </h2>
              <p className="mt-1 mb-md text-body-sm text-on-surface-variant">
                {t("stats.calendarNote")}
              </p>
              <AnnualHeatmap
                heatmapData={heatmapData}
                activeDay={activeHeatmapDay}
                setActiveDay={setActiveHeatmapDay}
                t={t}
              />
            </section>
          </div>
        )}
      </main>
    </AppLayout>
  );
}

function TagDetails({ tags, params, setParams }) {
  const { t, formatDate } = useLanguage();
  const tag = params.get("tag") || "";
  const today = getLocalDate();
  const start = parseCalendarDate(today);
  start.setDate(start.getDate() - 29);
  const startKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  const from = params.get("from") ?? startKey;
  const to = params.get("to") ?? today;
  const validRange = Boolean(parseCalendarDate(from) && parseCalendarDate(to) && from <= to);
  const result = useTagStatsQuery(tag, from, to, Boolean(tag && validRange));
  const total = result.data?.counts.reduce((sum, count) => sum + count, 0);
  const field = "mt-1 block min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-body-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
  const update = (key, value) => setParams((current) => {
    const next = new URLSearchParams(current);
    next.set(key, value);
    return next;
  }, { replace: true });

  return (
    <section className="mt-md rounded-xl bg-surface-container-low border border-outline-variant/20 p-md">
      <label className="block text-label-md">
        {t("stats.tagDetails")}
        <select className={field} value={tag} onChange={(event) => update("tag", event.target.value)}>
          <option value="">{t("stats.chooseTag")}</option>
          {tag && !tags.some((item) => item.tag === tag) && <option value={tag}>#{getLocalizedTag(tag, t)}</option>}
          {tags.map((item) => <option key={item.tag} value={item.tag}>#{getLocalizedTag(item.tag, t)}</option>)}
        </select>
      </label>
      {tag && (
        <>
          <div className="mt-sm grid grid-cols-2 gap-xs">
            <label className="min-w-0 text-label-md">{t("entrySearch.from")}
              <input className={field} type="date" value={from} max={to || undefined} onChange={(event) => update("from", event.target.value)} />
            </label>
            <label className="min-w-0 text-label-md">{t("entrySearch.to")}
              <input className={field} type="date" value={to} min={from || undefined} onChange={(event) => update("to", event.target.value)} />
            </label>
          </div>
          {!validRange ? (
            <p className="mt-sm text-body-sm text-on-surface-variant">{t("stats.chooseDateRange")}</p>
          ) : result.isError ? (
            <div className="mt-sm"><ErrorNotice error={result.error} onRetry={() => result.refetch()} retrying={result.isFetching} /></div>
          ) : result.isPending ? (
            <p className="mt-sm text-body-sm" role="status">{t("common.loading")}</p>
          ) : (
            <>
              {total === 0 ? (
                <p role="status" className="mt-sm text-body-sm text-on-surface-variant">{t("stats.emptyTagRange")}</p>
              ) : (
                <>
                  <p className="mt-md text-body-md" aria-live="polite">{t("stats.totalEntries")}: <strong>{total}</strong></p>
                  <ul className="mt-xs">
                    {result.data.counts.map((count, index) => {
                      const mood = index + 1;
                      const row = (
                        <>
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                            <span aria-hidden="true"><MoodIcon mood={mood} /></span>
                            <span className="sr-only">{getMoodInfo(mood, t).label}</span>
                          </span>
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-container-high" aria-hidden="true">
                            <span className={`block h-full rounded-full ${moodBarColors[mood]}`} style={{ width: `${100 * count / total}%` }} />
                          </span>
                          <strong className="w-8 shrink-0 text-right tabular-nums">{count}</strong>
                        </>
                      );
                      const rowClass = "flex min-h-11 items-center gap-xs rounded-lg px-2 text-body-sm";
                      return <li key={mood}>
                        {count > 0 ? (
                          <Link className={`${rowClass} hover:bg-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}
                            state={STATS_SEARCH_STATE} to={statsSearchLink({ tag, from, to, mood })}>{row}</Link>
                        ) : <div className={rowClass}>{row}</div>}
                      </li>;
                    })}
                  </ul>
                  {result.data.date && (
                    <Link to={calendarDateLink(result.data.date)} state={STATS_SEARCH_STATE} className={DATA_LINK}>{formatDate(result.data.date)}</Link>
                  )}
                  {total > 1 && <p className="mt-sm text-body-sm">{t("stats.tagReflection")}</p>}
                  <Link to={statsSearchLink({ tag, from, to })} state={STATS_SEARCH_STATE} className={DATA_LINK}>{t("stats.viewEntries")}</Link>
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

/* Mood Line Chart SVG Component */
function MoodLineChart({ series, t }) {
  const { formatDate } = useLanguage();
  const chartRef = useRef(null);
  const gradientId = useId();
  const [width, setWidth] = useState(360);
  const hasSeries = series.length > 0;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) {
        setWidth(entry.contentRect.width);
      }
    });
    if (chartRef.current) observer.observe(chartRef.current);
    return () => observer.disconnect();
  }, [hasSeries]);

  if (!hasSeries) {
    return null;
  }

  const plotLeft = 30;
  const plotRight = Math.max(plotLeft + 40, width - 14);
  const plotWidth = plotRight - plotLeft;
  const plotBottom = 170;

  const validPoints = series.map((pt, index) => {
    const x = (index / (series.length - 1 || 1)) * plotWidth + plotLeft;
    const y = pt.mood ? plotBottom - ((pt.mood - 1) / 4) * 140 : plotBottom;
    return { ...pt, x, y, hasVal: pt.mood != null };
  });

  const loggedPoints = validPoints.filter((p) => p.hasVal);
  const segments = [];
  validPoints.forEach((point, index) => {
    if (!point.hasVal) return;
    if (index === 0 || !validPoints[index - 1].hasVal) segments.push([]);
    segments[segments.length - 1].push(point);
  });

  const pathD = segments.map(getSmoothPath).join(" ");
  const areaPaths = segments
    .filter((seg) => seg.length > 1)
    .map((seg) => {
      const line = getSmoothPath(seg);
      const first = seg[0];
      const last = seg[seg.length - 1];
      return `${line} L ${last.x},${plotBottom} L ${first.x},${plotBottom} Z`;
    });

  // Smart decimation for X-axis labels to prevent overlap
  const total = validPoints.length;
  const shouldShowLabel = (i) => {
    if (total <= 7) return true;
    if (total <= 14) return i % 2 === 0 || i === total - 1;
    if (total <= 31) return i % 5 === 0 || i === total - 1;
    return i % Math.ceil(total / 6) === 0 || i === total - 1;
  };

  const isDense = total > 31;
  const pointLabel = ({ date, mood }) => {
    const options = { month: "long", year: "numeric" };
    const label = date.length === 7
      ? formatDate(`${date}-01`, options)
      : formatDate(date, { ...options, day: "numeric" });
    return `${label} · ${mood} / 5`;
  };

  return (
    <div ref={chartRef} className="mt-md w-full">
      <svg
        viewBox={`0 0 ${width} 210`}
        className="w-full overflow-visible"
        role="group"
        aria-label={t("stats.moodDynamics")}
      >
        <title>{t("stats.moodDynamics")}</title>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--color-primary))" stopOpacity="0.16" />
            <stop offset="100%" stopColor="rgb(var(--color-primary))" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Y-axis Grid lines & Level labels */}
        {[1, 2, 3, 4, 5].map((level) => {
          const y = plotBottom - ((level - 1) / 4) * 140;
          return (
            <g key={level}>
              <text
                x={plotLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-on-surface-variant text-[11px] font-semibold tabular-nums select-none"
              >
                {level}
              </text>
              <line
                x1={plotLeft}
                y1={y}
                x2={plotRight}
                y2={y}
                stroke="currentColor"
                strokeDasharray="3 4"
                className="text-outline-variant/40"
                strokeWidth="1"
              />
            </g>
          );
        })}

        {/* Soft area wash beneath contiguous segments */}
        {areaPaths.map((d, idx) => (
          <path key={idx} d={d} fill={`url(#${gradientId})`} />
        ))}

        {/* Break the curve at days without entries. */}
        {loggedPoints.length > 0 && (
          <path
            d={pathD}
            fill="none"
            stroke="rgb(var(--color-primary))"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Data points & X-axis Labels */}
        {validPoints.map((pt, i) => (
          <g key={i}>
            {shouldShowLabel(i) && (
              <text
                x={pt.x}
                y="198"
                textAnchor="middle"
                className="fill-on-surface-variant text-[11px] font-medium tabular-nums select-none"
              >
                {pt.label}
              </text>
            )}
          </g>
        ))}
        {loggedPoints.map((pt) => (
          <Link key={pt.date} to={statsPointLink(pt.date)} state={STATS_SEARCH_STATE}
            aria-label={pointLabel(pt)} className="group focus:outline-none">
            <title>{pointLabel(pt)}</title>
            <circle cx={pt.x} cy={pt.y} r={Math.min(22, Math.max(5, plotWidth / (2 * (total - 1 || 1))))} fill="transparent" />
            <circle cx={pt.x} cy={pt.y} r={isDense ? 2.5 : 3.5}
              className="fill-surface-container-lowest stroke-primary group-hover:fill-primary group-focus-visible:fill-primary group-focus-visible:stroke-[5px]"
              strokeWidth="1.75" />
          </Link>
        ))}
      </svg>
      {loggedPoints.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer rounded-lg py-3 text-label-md text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {t("stats.chartEntries")}
          </summary>
          <ul className="flex flex-wrap gap-xs">
            {loggedPoints.map((point) => (
              <li key={point.date}><Link className={DATA_LINK} to={statsPointLink(point.date)} state={STATS_SEARCH_STATE}>{pointLabel(point)}</Link></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/* Day-of-Week Bar Chart Component */
function DayOfWeekBarChart({ data, language }) {
  const daysRu = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "ВС"];
  const daysEn = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
  const dayLabels = language === "ru" ? daysRu : daysEn;

  function getDayMoodColor(avg) {
    if (!avg || avg <= 0) return "bg-surface-container-high";
    if (avg >= 4.2) return "bg-mood-rad";
    if (avg >= 3.4) return "bg-mood-good";
    if (avg >= 2.6) return "bg-mood-meh";
    if (avg >= 1.8) return "bg-mood-bad";
    return "bg-mood-awful";
  }

  return (
    <div className="mt-md flex items-end justify-between gap-1.5 sm:gap-2 pt-2 h-48">
      {Array.from({ length: 7 }, (_, i) => i + 1).map((dow, idx) => {
        const item = data.find((d) => d.day === dow);
        const avg = item?.avg_mood || 0;
        const heightPct = avg > 0 ? (avg / 5) * 100 : 8;
        const barColor = getDayMoodColor(avg);

        return (
          <div key={dow} className="flex-1 flex flex-col items-center h-full justify-end gap-1.5">
            <span className="text-[11px] font-bold tabular-nums text-on-surface">
              {avg > 0 ? Number(avg).toFixed(1) : "—"}
            </span>
            <div className="w-full max-w-[30px] bg-surface-container-low border border-outline-variant/15 rounded-t-xl h-32 flex items-end overflow-hidden p-0.5">
              <div
                className={`w-full rounded-t-lg transition-[height] duration-slow ease-standard ${barColor}`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
            <span className="text-label-sm font-semibold text-on-surface-variant mt-0.5">
              {dayLabels[idx]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* Annual Heatmap Component (Soft Editorial Mood Spectrum) */
function AnnualHeatmap({ heatmapData, activeDay, setActiveDay, t }) {
  const scrollRef = useRef(null);
  const todayRef = useRef(null);
  const hasAutoScrolledRef = useRef(false);
  const selectedCellRef = useRef(null);
  const selectedActionRef = useRef(null);
  const { language } = useLanguage();

  useEffect(() => {
    if (activeDay && selectedCellRef.current) selectedActionRef.current?.focus();
  }, [activeDay]);

  const monthsRu = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
  const monthsEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const months = language === "ru" ? monthsRu : monthsEn;

  const dayLabelsRu = ["Пн", "", "Ср", "", "Пт", "", ""];
  const dayLabelsEn = ["Mon", "", "Wed", "", "Fri", "", ""];
  const dayLabels = language === "ru" ? dayLabelsRu : dayLabelsEn;

  const weeks = useMemo(() => {
    if (!heatmapData || heatmapData.length === 0) return [];

    const result = [];
    let currentWeek = [];

    const firstDay = heatmapData[0];
    const firstDow = firstDay.day_of_week; // 1=Mon..7=Sun
    for (let i = 1; i < firstDow; i++) {
      currentWeek.push(null);
    }

    heatmapData.forEach((day) => {
      currentWeek.push(day);
      if (currentWeek.length === 7) {
        result.push(currentWeek);
        currentWeek = [];
      }
    });

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null);
      }
      result.push(currentWeek);
    }

    return result;
  }, [heatmapData]);

  // Compute month label positions
  const monthHeaders = useMemo(() => {
    if (!weeks.length) return [];
    const headers = [];
    let lastMonth = -1;

    weeks.forEach((week, wIdx) => {
      const validDay = week.find((d) => d !== null);
      if (!validDay) return;
      const mIdx = parseInt(validDay.date.split("-")[1], 10) - 1;
      if (mIdx !== lastMonth) {
        lastMonth = mIdx;
        headers.push({
          monthIdx: mIdx,
          weekIdx: wIdx,
          name: months[mIdx],
        });
      }
    });

    return headers.filter(
      (header, index) => !headers[index + 1] || headers[index + 1].weekIdx - header.weekIdx >= 3
    );
  }, [weeks, months]);

  // Auto-scroll to today (current date) on mount/update
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !weeks.length || hasAutoScrolledRef.current) return;

    let timeoutId;
    let rafId;

    const scrollToToday = () => {
      const c = scrollRef.current;
      if (!c) return;
      if (c.clientWidth === 0) {
        timeoutId = setTimeout(scrollToToday, 50);
        return;
      }

      const todayStr = getLocalDate();

      if (todayRef.current) {
        const todayEl = todayRef.current;
        const containerRect = c.getBoundingClientRect();
        const todayRect = todayEl.getBoundingClientRect();
        const cellLeftInContent = todayRect.left - containerRect.left + c.scrollLeft;

        const stickyCol = c.querySelector(".sticky");
        const stickyWidth = stickyCol ? stickyCol.offsetWidth : 34;

        const visibleWidth = c.clientWidth - stickyWidth;
        const targetScrollLeft =
          cellLeftInContent - stickyWidth - visibleWidth / 2 + todayRect.width / 2;

        c.scrollLeft = Math.max(0, targetScrollLeft);
        hasAutoScrolledRef.current = true;
      } else {
        const lastDay = heatmapData[heatmapData.length - 1];
        const firstDay = heatmapData[0];
        if (lastDay && todayStr > lastDay.date) {
          c.scrollLeft = c.scrollWidth;
          hasAutoScrolledRef.current = true;
        } else if (firstDay && todayStr < firstDay.date) {
          c.scrollLeft = 0;
          hasAutoScrolledRef.current = true;
        }
      }
    };

    scrollToToday();
    rafId = requestAnimationFrame(scrollToToday);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
    };
  }, [weeks, heatmapData]);

  const moodColors = {
    1: "bg-mood-awful border-mood-awful/40",
    2: "bg-mood-bad border-mood-bad/40",
    3: "bg-mood-meh border-mood-meh/40",
    4: "bg-mood-good border-mood-good/40",
    5: "bg-mood-rad border-mood-rad/40",
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    try {
      const date = new Date(dateStr + "T00:00:00");
      return date.toLocaleDateString(language === "ru" ? "ru-RU" : "en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  if (!heatmapData || heatmapData.length === 0) {
    return (
      <div className="py-8 text-center text-body-sm text-on-surface-variant font-medium">
        {t("stats.noData")}
      </div>
    );
  }

  const activeDayMoodInfo = activeDay?.mood ? getMoodInfo(activeDay.mood, t) : null;

  return (
    <div className="space-y-md w-full">
      {/* Scrollable Heatmap Container */}
      <div
        ref={scrollRef}
        className="overflow-x-auto scrollbar-thin touch-pan-x pb-2 pt-1 relative rounded-lg"
      >
        <div
          className="grid gap-[3px] inline-grid select-none"
          style={{
            gridTemplateColumns: `auto repeat(${weeks.length}, 32px)`,
            gridTemplateRows: `auto repeat(7, 32px)`,
          }}
        >
          {/* Sticky top-left corner */}
          <div className="sticky left-0 bg-surface-container-lowest z-20 pr-2 border-r border-outline-variant/15" />

          {/* Month Headers */}
          {monthHeaders.map((header) => (
            <div
              key={`${header.monthIdx}-${header.weekIdx}`}
              className="text-[11px] font-medium text-on-surface-variant whitespace-nowrap overflow-visible leading-none pb-1"
              style={{
                gridRow: 1,
                gridColumnStart: header.weekIdx + 2,
              }}
            >
              {header.name}
            </div>
          ))}

          {/* Sticky Day Labels */}
          {dayLabels.map((label, dIdx) => (
            <div
              key={dIdx}
              className="sticky left-0 bg-surface-container-lowest z-20 pr-2 flex items-center justify-end text-[11px] font-medium text-on-surface-variant leading-none border-r border-outline-variant/15 min-w-[24px]"
              style={{
                gridRow: dIdx + 2,
                gridColumn: 1,
              }}
            >
              {label}
            </div>
          ))}

          {/* Heatmap Grid Cells */}
          {weeks.map((week, wIdx) =>
            week.map((day, dIdx) => {
              if (!day) {
                return (
                  <div
                    key={`empty-${wIdx}-${dIdx}`}
                    style={{
                      gridRow: dIdx + 2,
                      gridColumn: wIdx + 2,
                    }}
                    className="h-6 w-6 rounded-[4px] opacity-0 pointer-events-none"
                  />
                );
              }

              const hasMood = day.mood !== null && day.mood !== undefined;
              const isSelected = activeDay?.date === day.date;
              const isToday = day.date === getLocalDate();

              return (
                <button
                  key={day.date}
                  ref={isToday ? todayRef : null}
                  type="button"
                  data-today={isToday ? "true" : undefined}
                  aria-label={`${formatDate(day.date)}: ${hasMood ? `${day.mood}/5` : t("stats.noData")}`}
                  aria-pressed={isSelected}
                  title={`${formatDate(day.date)}${isToday ? ` (${t("common.today")})` : ""}: ${
                    hasMood ? `${day.mood}/5` : t("stats.noData")
                  }`}
                  onClick={(event) => {
                    haptics.selection();
                    selectedCellRef.current = event.detail === 0 ? event.currentTarget : null;
                    if (isSelected && selectedCellRef.current) selectedActionRef.current?.focus();
                    setActiveDay(day);
                  }}
                  style={{
                    gridRow: dIdx + 2,
                    gridColumn: wIdx + 2,
                  }}
                  className={`h-8 w-8 rounded-[5px] border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                    hasMood
                      ? moodColors[day.mood]
                      : "bg-surface-container-low border-outline-variant/20 dark:bg-surface-container/60 hover:border-outline-variant/60"
                  } ${
                    isSelected
                      ? "ring-2 ring-primary ring-offset-1 ring-offset-surface-container-lowest z-10"
                      : isToday
                      ? "ring-1 ring-primary/80 ring-offset-1 ring-offset-surface-container-lowest z-10"
                      : "hover:ring-1 hover:ring-primary/60"
                  }`}
                />
              );
            })
          )}
        </div>
      </div>

      {/* Selected Day Floating Detail */}
      {activeDay && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-container-low border border-outline-variant/15 px-md py-sm text-body-sm"
        >
          <div role="status" className="flex items-center gap-sm min-w-0">
            {activeDayMoodInfo ? (
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${activeDayMoodInfo.bg}`}
              >
                <MoodIcon mood={activeDay.mood} className="text-[20px]" />
              </span>
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant">
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                  calendar_today
                </span>
              </span>
            )}
            <div className="min-w-0">
              <span className="font-semibold text-on-surface">{formatDate(activeDay.date)}</span>
              <span className="text-on-surface-variant mx-1.5">•</span>
              {activeDayMoodInfo ? (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-label-sm font-semibold tabular-nums ${activeDayMoodInfo.bg} ${activeDayMoodInfo.onContainer}`}
                >
                  {activeDayMoodInfo.label} ({activeDay.mood}/5)
                </span>
              ) : (
                <span className="text-on-surface-variant">{t("stats.noData")}</span>
              )}
            </div>
          </div>
          {activeDayMoodInfo && (
            <Link ref={selectedActionRef} to={calendarDateLink(activeDay.date)} state={STATS_SEARCH_STATE} className={DATA_LINK}
              aria-label={t("stats.openDatedEntry", { date: formatDate(activeDay.date) })}>
              {t("stats.openEntry")}
            </Link>
          )}
          <button
            ref={activeDayMoodInfo ? null : selectedActionRef}
            type="button"
            onClick={() => {
              setActiveDay(null);
              selectedCellRef.current?.focus();
              selectedCellRef.current = null;
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={t("common.close")}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              close
            </span>
          </button>
        </div>
      )}

      {/* Soft Editorial Mood Spectrum Legend */}
      <div className="flex flex-wrap items-center justify-between gap-sm text-label-sm text-on-surface-variant pt-sm border-t border-outline-variant/15">
        <span className="font-semibold text-label-sm">{t("stats.heatmapLegend")}</span>
        <div className="flex items-center gap-2 text-label-sm">
          <span className="text-on-surface-variant font-medium">
            {t("stats.spectrumAwful", "Awful")}
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((m) => (
              <span
                key={m}
                className={`h-3.5 w-3.5 rounded-[3px] border ${moodColors[m]}`}
                title={`${m}/5`}
              />
            ))}
          </div>
          <span className="text-on-surface-variant font-medium">
            {t("stats.spectrumRad", "Rad")}
          </span>
        </div>
      </div>
    </div>
  );
}

function getSmoothPath(points) {
  if (!points || points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x},${points[0].y}`;
  let d = `M ${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const mx = (p0.x + p1.x) / 2;
    d += ` C ${mx},${p0.y} ${mx},${p1.y} ${p1.x},${p1.y}`;
  }
  return d;
}
