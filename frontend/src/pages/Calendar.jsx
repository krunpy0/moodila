import ErrorNotice from '../components/ErrorNotice'
/* Hallmark · designed-as-app · design-system: DESIGN.md */
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useEntriesQuery, useFriendEntriesQuery, useFriendsQuery } from "../api/queries";
import { getLocalDate } from "../api/client";
import SupportPreferenceNote from '../components/SupportPreferenceNote'
import AppLayout from "../components/AppLayout";
import { CalendarSkeleton } from "../components/skeleton/PageSkeletons";
import VoiceNotePlayer from "../components/VoiceNotePlayer";
import ImageWithSkeleton from "../components/ImageWithSkeleton";
import MoodIcon from "../components/MoodIcon";
import { getMoodInfo, getLocalizedTag } from "../utils/moods";
import { useLanguage } from "../context/LanguageContext";
import { haptics } from "../utils/haptics";
import { parseCalendarDate, weeklyReflection } from "../utils/calendarStats";
import { useModalKeyboard } from "../hooks/useModalKeyboard";

const weekdaysEn = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const weekdaysRu = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "ВС"];

export default function Calendar() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const friendIdParam = searchParams.get("friend");
  const dateParam = !friendIdParam && parseCalendarDate(searchParams.get("date")) ? searchParams.get("date") : null;
  const monthParam = searchParams.get("month");
  const weekDate = parseCalendarDate(searchParams.get("week"));
  const viewMode = weekDate && !dateParam ? "week" : "month";
  const weekStart = startOfWeek(weekDate ?? new Date());
  const [month, setMonth] = useState(() => startOfMonth(parseCalendarDate(dateParam) ?? parseCalendarDate(`${monthParam}-01`) ?? new Date()));
  const [selectedDate, setSelectedDate] = useState(() => parseCalendarDate(dateParam) ? dateParam : getLocalDate());
  const [friendMenuOpen, setFriendMenuOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(() => Boolean(parseCalendarDate(dateParam)));
  const [touchStart, setTouchStart] = useState(null);
  const [inspectorSlideAnim, setInspectorSlideAnim] = useState('');
  const friendMenuRef = useRef(null);
  const inspectorRef = useRef(null);
  const closeInspector = useCallback(() => {
    setInspectorOpen(false);
    if (dateParam) {
      if (state?.fromStats) {
        navigate(-1);
        return;
      }
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("date");
        next.delete("week");
        next.set("month", dateParam.slice(0, 7));
        return next;
      }, { replace: true });
    }
  }, [dateParam, navigate, setSearchParams, state?.fromStats]);
  useModalKeyboard(closeInspector, inspectorOpen, inspectorRef);

  const { t, language, dateLocale, formatDate: formatDateLocale } = useLanguage();
  const weekdays = language === "ru" ? weekdaysRu : weekdaysEn;

  const monthKey = formatMonth(month);
  const weekEnd = addDays(weekStart, 6);
  const weekStartMonthKey = formatMonth(weekStart);
  const weekEndMonthKey = formatMonth(weekEnd);
  const isMultiMonthWeek = viewMode === "week" && weekStartMonthKey !== weekEndMonthKey;

  const friendsQuery = useFriendsQuery();
  const friends = useMemo(() => friendsQuery.data || [], [friendsQuery.data]);
  const selectedFriend = friends.find((friend) => String(friend.id) === friendIdParam);

  const ownMonthEntriesQuery = useEntriesQuery(viewMode === "month" ? monthKey : weekStartMonthKey);
  const ownEndMonthEntriesQuery = useEntriesQuery(isMultiMonthWeek ? weekEndMonthKey : null, isMultiMonthWeek);

  const friendMonthEntriesQuery = useFriendEntriesQuery(
    selectedFriend?.id,
    viewMode === "month" ? monthKey : weekStartMonthKey,
    Boolean(selectedFriend)
  );
  const friendEndMonthEntriesQuery = useFriendEntriesQuery(
    selectedFriend?.id,
    weekEndMonthKey,
    Boolean(selectedFriend) && isMultiMonthWeek
  );

  const activeEntriesQuery = selectedFriend ? friendMonthEntriesQuery : ownMonthEntriesQuery;
  const activeEndEntriesQuery = selectedFriend ? friendEndMonthEntriesQuery : ownEndMonthEntriesQuery;

  const entries = useMemo(() => {
    const mainList = activeEntriesQuery.data || [];
    const secondaryList = isMultiMonthWeek ? (activeEndEntriesQuery.data || []) : [];
    return [...mainList, ...secondaryList];
  }, [activeEntriesQuery.data, activeEndEntriesQuery.data, isMultiMonthWeek]);

  const isLoading = (viewMode === "month" && activeEntriesQuery.isLoading) || (friendIdParam && friendsQuery.isLoading);
  const failedQuery = [activeEntriesQuery, ...(isMultiMonthWeek ? [activeEndEntriesQuery] : []), ...(friendIdParam ? [friendsQuery] : [])].find((query) => query.isError);
  const error = failedQuery?.error;

  const updateCalendarParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next, { replace: true, state });
  };

  useEffect(() => {
    const date = parseCalendarDate(dateParam);
    if (!date) return;
    setMonth(startOfMonth(date));
    setSelectedDate(dateParam);
    setInspectorOpen(true);
  }, [dateParam]);

  useEffect(() => {
    if (friendIdParam && friendsQuery.isSuccess && !selectedFriend) {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("friend");
        return next;
      }, { replace: true });
    }
  }, [friendIdParam, friendsQuery.isSuccess, selectedFriend, setSearchParams]);

  useEffect(() => {
    if (!friendMenuOpen) return;
    const handleClickOutside = (e) => {
      if (friendMenuRef.current && !friendMenuRef.current.contains(e.target)) {
        setFriendMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [friendMenuOpen]);

  const entriesByDate = useMemo(
    () => Object.fromEntries(entries.map((entry) => [entry.date, entry])),
    [entries],
  );

  const monthSummary = useMemo(() => {
    if (viewMode !== "month" || entries.length === 0) return null;
    const validEntries = entries.filter((e) => e.mood);
    if (validEntries.length === 0) return null;

    const moodCounts = {};
    const tagCounts = {};
    validEntries.forEach((e) => {
      moodCounts[e.mood] = (moodCounts[e.mood] || 0) + 1;
      if (e.tags && Array.isArray(e.tags)) {
        e.tags.forEach((tag) => {
          tagCounts[tag] = (tagCounts[tag] || 0) + 1;
        });
      }
    });

    let dominantMood = null;
    let maxMoodCount = 0;
    Object.entries(moodCounts).forEach(([m, count]) => {
      if (count > maxMoodCount) {
        maxMoodCount = count;
        dominantMood = Number(m);
      }
    });

    let topTag = null;
    let maxTagCount = 0;
    Object.entries(tagCounts).forEach(([tag, count]) => {
      if (count > maxTagCount) {
        maxTagCount = count;
        topTag = tag;
      }
    });

    return {
      totalEntries: validEntries.length,
      dominantMood,
      dominantMoodInfo: dominantMood ? getMoodInfo(dominantMood, t) : null,
      topTag,
    };
  }, [entries, viewMode, t]);

  const days = viewMode === "week"
    ? getWeekDays(weekStart).map((date) => ({ date, currentMonth: true }))
    : calendarDays(month);
  const todayKey = getLocalDate();
  const reflection = viewMode === "week" && !friendIdParam && ownMonthEntriesQuery.isSuccess &&
    (!isMultiMonthWeek || ownEndMonthEntriesQuery.isSuccess)
    ? weeklyReflection(
        days.map(({ date }) => formatDate(date)).filter((date) => date <= todayKey).map((date) => entriesByDate[date]).filter(Boolean),
        formatDate(weekStart) <= todayKey && todayKey <= formatDate(weekEnd),
      )
    : null;

  const setWeekStart = (date) => updateCalendarParams({ week: formatDate(date), month: null });
  const openDay = (date) => {
    haptics.selection();
    setSelectedDate(date);
    if (viewMode === "week" || !window.matchMedia("(min-width: 1024px)").matches) {
      setInspectorOpen(true);
    }
  };

  const navigateInspectorDate = (delta) => {
    if (!selectedDate) return;
    haptics.selection();
    const targetDate = addDays(parseCalendarDate(selectedDate), delta);
    const targetStr = formatDate(targetDate);

    if (targetDate.getMonth() !== month.getMonth() || targetDate.getFullYear() !== month.getFullYear()) {
      setMonth(startOfMonth(targetDate));
    }

    setInspectorSlideAnim(
      delta > 0
        ? 'animate-in slide-in-from-right-8 fade-in duration-200'
        : 'animate-in slide-in-from-left-8 fade-in duration-200'
    );
    setSelectedDate(targetStr);
    if (dateParam) updateCalendarParams({ date: targetStr });

    setTimeout(() => {
      setInspectorSlideAnim('');
    }, 200);
  };

  const handleTouchStart = (e) => {
    setTouchStart({
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    });
  };

  const handleTouchEnd = (e) => {
    if (!touchStart) return;
    const touchEnd = {
      x: e.changedTouches[0].clientX,
      y: e.changedTouches[0].clientY,
    };
    const diffX = touchEnd.x - touchStart.x;
    const diffY = touchEnd.y - touchStart.y;

    if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY) * 1.2) {
      haptics.selection();
      if (diffX < 0) {
        if (viewMode === "month") {
          setMonth((current) => addMonths(current, 1));
        } else {
          setWeekStart(addWeeks(weekStart, 1));
        }
      } else {
        if (viewMode === "month") {
          setMonth((current) => addMonths(current, -1));
        } else {
          setWeekStart(addWeeks(weekStart, -1));
        }
      }
    }
    setTouchStart(null);
  };

  return (
    <AppLayout>
      <main className="mx-auto min-h-screen w-full max-w-md lg:max-w-6xl xl:max-w-7xl bg-background pb-28 lg:pb-12 text-on-surface px-0 lg:px-6 py-0 lg:py-6">
      <header className="px-container-margin py-md" ref={friendMenuRef}>
        {selectedFriend ? (
          <div className="rounded-[24px] bg-surface-container-lowest p-md cloud-shadow">
            <button
              type="button"
              aria-expanded={friendMenuOpen}
              onClick={() => setFriendMenuOpen((open) => !open)}
              className="flex w-full items-center justify-between text-left active:scale-[0.98]"
            >
              <div className="flex items-center gap-md">
                <FriendAvatar friend={selectedFriend} size="large" />
                <span className="flex flex-col">
                  <span className="text-label-sm font-label-sm text-on-surface-variant/60">
                    {t('calendar.viewingFriend', { name: '' })}
                  </span>
                  <span className="text-headline-lg-mobile font-headline-lg-mobile font-bold">
                    {friendName(selectedFriend)}
                  </span>
                </span>
              </div>
              <span className="material-symbols-outlined text-primary">expand_more</span>
            </button>
            {friendMenuOpen && (
              <div className="mt-md border-t border-outline-variant pt-md">
                <button
                  type="button"
                  onClick={() => {
                    setFriendMenuOpen(false);
                    updateCalendarParams({ friend: null });
                  }}
                  className="flex w-full items-center gap-sm rounded-xl p-2 text-left hover:bg-surface-container-low"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-container text-primary">
                    <span className="material-symbols-outlined">person</span>
                  </span>
                  <span className="text-body-md font-body-md">{t('calendar.myCalendar')}</span>
                </button>
                {friends.map((friend) => (
                  <button
                    type="button"
                    key={friend.id}
                    onClick={() => {
                      setFriendMenuOpen(false);
                      updateCalendarParams({ friend: friend.id, date: null });
                    }}
                    className="mt-xs flex w-full items-center justify-between rounded-xl p-2 text-left hover:bg-surface-container-low"
                  >
                    <span className="flex items-center gap-sm">
                      <FriendAvatar friend={friend} />
                      <span className="text-body-md font-body-md">{friendName(friend)}</span>
                    </span>
                    <span className="material-symbols-outlined text-on-surface-variant/20">chevron_right</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="relative">
          <button
            type="button"
            aria-expanded={friendMenuOpen}
            onClick={() => setFriendMenuOpen((open) => !open)}
            className="flex w-full items-center justify-between rounded-[24px] bg-surface-container-lowest p-md text-left cloud-shadow active:scale-[0.98]"
          >
            <span className="min-w-0 pr-12 text-headline-lg-mobile font-headline-lg-mobile font-bold">{t('calendar.myCalendar')}</span>
            <span className="material-symbols-outlined text-primary">expand_more</span>
          </button>
          {!friendIdParam && <Link to="/entries/search" aria-label={t('entrySearch.title')} title={t('entrySearch.title')} className="absolute right-12 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-primary hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><span className="material-symbols-outlined" aria-hidden="true">search</span></Link>}
          </div>
        )}
        {!selectedFriend && friendMenuOpen && (
          <div className="mt-xs rounded-[24px] bg-surface-container-lowest p-md cloud-shadow">
            <p className="mb-xs text-label-sm font-label-sm text-on-surface-variant/60">{t('calendar.myCalendar')}</p>
            {friends.length ? friends.map((friend) => (
              <button
                type="button"
                key={friend.id}
                onClick={() => {
                  setFriendMenuOpen(false);
                  updateCalendarParams({ friend: friend.id, date: null });
                }}
                className="flex w-full items-center justify-between rounded-xl p-2 text-left hover:bg-surface-container-low"
              >
                <span className="flex items-center gap-sm">
                  <FriendAvatar friend={friend} />
                  <span className="text-body-md font-body-md">{friendName(friend)}</span>
                </span>
                <span className="material-symbols-outlined text-on-surface-variant/20">chevron_right</span>
              </button>
            )) : <p className="p-2 text-body-sm font-body-sm text-on-surface-variant">{t('friends.noFriends')}</p>}
          </div>
        )}
      </header>

      {isLoading ? <section className="px-container-margin pt-md"><CalendarSkeleton /></section> : <>
      <section className="mb-lg px-container-margin" aria-label="Calendar view">
        <div className="flex gap-1 rounded-full bg-surface-container-low p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "week"}
            onClick={() => {
              haptics.selection();
              if (viewMode !== "week") {
                const today = new Date();
                if (month.getMonth() === today.getMonth() && month.getFullYear() === today.getFullYear()) {
                  setWeekStart(startOfWeek(today));
                } else {
                  setWeekStart(startOfWeek(month));
                }
              }
            }}
            className={`flex-1 rounded-full py-2 text-label-lg transition-all duration-fast ease-out ${
              viewMode === "week"
                ? "bg-surface-container-lowest text-on-surface shadow-subtle font-bold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {t('calendar.week')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "month"}
            onClick={() => {
              haptics.selection();
              if (viewMode !== "month") {
                setMonth(startOfMonth(weekStart));
                updateCalendarParams({ week: null, month: formatMonth(weekStart) });
              }
            }}
            className={`flex-1 rounded-full py-2 text-label-lg transition-all duration-fast ease-out ${
              viewMode === "month"
                ? "bg-surface-container-lowest text-on-surface shadow-subtle font-bold"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {t('calendar.month')}
          </button>
        </div>
      </section>

      <section className="mb-md flex items-center justify-between px-container-margin">
        <button
          type="button"
          aria-label={viewMode === "month" ? "Previous month" : "Previous week"}
          onClick={() => {
            haptics.selection();
            if (viewMode === "month") {
              setMonth((current) => addMonths(current, -1));
            } else {
              setWeekStart(addWeeks(weekStart, -1));
            }
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high active:scale-95 transition-colors"
        >
          <span className="material-symbols-outlined">chevron_left</span>
        </button>
        <h2 className="text-headline-md lg:text-headline-lg font-bold text-on-surface">
          {viewMode === "month"
            ? capitalizeFirstLetter(month.toLocaleDateString(dateLocale, {
                month: "long",
                year: "numeric",
              }))
            : formatWeekHeader(weekStart, weekEnd, dateLocale)}
        </h2>
        <button
          type="button"
          aria-label={viewMode === "month" ? "Next month" : "Next week"}
          onClick={() => {
            haptics.selection();
            if (viewMode === "month") {
              setMonth((current) => addMonths(current, 1));
            } else {
              setWeekStart(addWeeks(weekStart, 1));
            }
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high active:scale-95 transition-colors"
        >
          <span className="material-symbols-outlined">chevron_right</span>
        </button>
      </section>

      {viewMode === "month" ? (
        <section
          className="px-container-margin touch-pan-y lg:px-0"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
            {/* Left 7 columns: Month Calendar Grid */}
            <div className="winter-snow lg:col-span-7 lg:bg-surface-container-lowest lg:p-6 lg:rounded-xl xl:rounded-xxl lg:shadow-card lg:border lg:border-outline-variant/15">
              <div className="grid grid-cols-7 text-center select-none">
                {weekdays.map((day) => (
                  <span
                    key={day}
                    className="pb-sm text-label-sm font-bold text-on-surface-variant/70"
                  >
                    {day}
                  </span>
                ))}
                {days.map(({ date, currentMonth }) => {
                  const dateKey = formatDate(date);
                  const entry = entriesByDate[dateKey];
                  const mood = entry && getMoodInfo(entry.mood, t);
                  const todayKey = getLocalDate();
                  const today = dateKey === todayKey;
                  const future = dateKey > todayKey;
                  const isSelected = selectedDate === dateKey;

                  if (!currentMonth) {
                    return (
                      <span
                        key={dateKey}
                        className="flex h-20 lg:h-28 xl:h-32 items-start justify-center pt-1 lg:pt-3 text-body-md lg:text-body-lg text-on-surface-variant/20 select-none tabular-nums"
                      >
                        {date.getDate()}
                      </span>
                    );
                  }

                  if (future) {
                    return (
                      <div
                        key={dateKey}
                        aria-label={`${date.toLocaleDateString(dateLocale, {
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        })}`}
                        className="flex h-20 lg:h-28 xl:h-32 flex-col items-center gap-1 lg:gap-2 p-1 lg:p-2 rounded-xl lg:rounded-2xl text-body-md text-on-surface-variant/35 select-none"
                      >
                        <span className="lg:text-body-lg font-medium tabular-nums">{date.getDate()}</span>
                        <span className="flex aspect-square w-full max-w-10 sm:max-w-11 lg:max-w-12 shrink-0 items-center justify-center rounded-full bg-surface-container-low/40 border border-outline-variant/10 text-on-surface-variant/20">
                          <span className="h-1.5 w-1.5 rounded-full bg-outline-variant/30" />
                        </span>
                      </div>
                    );
                  }

                  const cellInner = (
                    <>
                      <span className={`flex items-center gap-0.5 lg:text-body-lg font-medium tabular-nums ${today ? "font-bold text-primary" : "text-on-surface/90"}`}>
                        {date.getDate()}
                        {!selectedFriend && entry?.is_hidden ? (
                          <span className="material-symbols-outlined text-[14px] lg:text-[16px] text-on-surface-variant" title={t('common.hiddenFromFriends')}>
                            lock
                          </span>
                        ) : !selectedFriend && entry?.has_custom_visibility ? (
                          <span className="material-symbols-outlined text-[14px] lg:text-[16px] text-primary" title={t('addEntry.customVisibilityBadge')}>
                            group
                          </span>
                        ) : null}
                      </span>

                      <span
                        className={`flex aspect-square w-full max-w-10 sm:max-w-11 lg:max-w-12 shrink-0 items-center justify-center rounded-full transition-[transform,background-color,border-color] duration-fast ease-out group-hover:-translate-y-0.5 ${
                          mood
                            ? mood.bg
                            : "bg-surface-container border border-outline-variant/20 text-on-surface-variant/50 group-hover:bg-surface-container-high group-hover:text-on-surface-variant"
                        } ${
                          isSelected ? "lg:ring-2 lg:ring-primary lg:ring-offset-2 lg:ring-offset-surface-container-lowest" : ""
                        }`}
                      >
                        {entry ? (
                          <MoodIcon mood={entry.mood} className="text-[20px] lg:text-[26px]" />
                        ) : (
                          <span className="material-symbols-outlined text-[16px] lg:text-[20px] select-none font-normal opacity-60 group-hover:opacity-100">add</span>
                        )}
                      </span>
                    </>
                  );

                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => openDay(dateKey)}
                      className="group w-full h-[76px] lg:h-28 xl:h-32 flex flex-col items-center gap-1 lg:gap-2 p-1 lg:p-2 rounded-xl lg:rounded-2xl text-body-md transition-colors duration-fast hover:bg-surface-container-low/50 active:scale-[0.98]"
                    >
                      {cellInner}
                    </button>
                  );
                })}
              </div>

              {/* Monthly Mood Summary */}
              {monthSummary && (
                <div className="mt-lg border-t border-outline-variant/20 pt-md">
                  <div className="flex items-center justify-between mb-sm">
                    <h3 className="text-headline-sm font-bold text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-primary text-[20px]">insights</span>
                      {t('calendar.monthSummary')}
                    </h3>
                    <span className="text-label-md text-on-surface-variant">
                      <span className="font-bold text-on-surface">{monthSummary.totalEntries}</span> {t('calendar.entriesCount')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-sm pt-xs">
                    {monthSummary.dominantMoodInfo && (
                      <div className="flex items-center gap-sm rounded-xl bg-surface-container-low p-sm border border-outline-variant/10">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${monthSummary.dominantMoodInfo.bg}`}>
                          <MoodIcon mood={monthSummary.dominantMood} className="text-[22px]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-overline text-on-surface-variant/70">{t('calendar.dominantMood')}</p>
                          <p className="text-body-md font-bold text-on-surface truncate">{monthSummary.dominantMoodInfo.label}</p>
                        </div>
                      </div>
                    )}

                    {monthSummary.topTag ? (
                      <div className="flex items-center gap-sm rounded-xl bg-surface-container-low p-sm border border-outline-variant/10">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container/40 text-primary">
                          <span className="material-symbols-outlined text-[20px]">tag</span>
                        </span>
                        <div className="min-w-0">
                          <p className="text-overline text-on-surface-variant/70">{t('calendar.topTag')}</p>
                          <p className="text-body-md font-bold text-on-surface truncate">#{getLocalizedTag(monthSummary.topTag, t)}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-sm rounded-xl bg-surface-container-low p-sm border border-outline-variant/10">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant/40">
                          <span className="material-symbols-outlined text-[20px]">tag</span>
                        </span>
                        <div className="min-w-0">
                          <p className="text-overline text-on-surface-variant/70">{t('calendar.topTag')}</p>
                          <p className="text-body-sm text-on-surface-variant/60">—</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right 5 columns: Day Detail Inspector (Desktop Only) */}
            <div className="winter-snow hidden lg:block lg:col-span-5 bg-surface-container-lowest p-6 lg:p-8 rounded-xl lg:rounded-2xl shadow-card border border-outline-variant/15 min-h-[480px]">
              {(() => {
                const activeDateStr = selectedDate || getLocalDate();
                const activeEntry = entriesByDate[activeDateStr];
                const activeMood = activeEntry && getMoodInfo(activeEntry.mood, t);
                const isFutureDate = activeDateStr > getLocalDate();
                const isTodayDate = activeDateStr === getLocalDate();
                const formattedDateStr = formatDateLocale(activeDateStr);

                return (
                  <div className="flex flex-col h-full justify-between space-y-6">
                    <div className="space-y-6">
                      <div className="flex items-center justify-between pb-4 border-b border-outline-variant/30">
                        <div>
                          <span className="text-overline text-on-surface-variant/70">
                            {isTodayDate ? t('common.today') : t('calendar.inspectorDate')}
                          </span>
                          <h3 className="text-headline-lg font-bold text-on-surface">
                            {formattedDateStr}
                          </h3>
                        </div>
                        {activeEntry?.is_hidden && !selectedFriend ? (
                          <span className="flex items-center gap-1 rounded-full bg-surface-container px-3 py-1 text-label-sm font-medium text-on-surface-variant">
                            <span className="material-symbols-outlined text-[16px]">lock</span>
                            {t('common.hiddenFromFriends')}
                          </span>
                        ) : activeEntry?.has_custom_visibility && !selectedFriend ? (
                          <span className="flex items-center gap-1 rounded-full bg-primary-container/60 px-3 py-1 text-label-sm font-medium text-primary">
                            <span className="material-symbols-outlined text-[16px]">group</span>
                            {t('addEntry.customVisibilityBadge')}
                          </span>
                        ) : null}
                      </div>

                      {activeEntry ? (
                        <div className="space-y-6 animate-in fade-in duration-200">
                          {/* Mood & Tag Header */}
                          <div className="flex items-center gap-4">
                            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${activeMood.bg}`}>
                              <MoodIcon mood={activeEntry.mood} className="text-[32px]" />
                            </span>
                            <div>
                              <h4 className="text-headline-md font-bold text-on-surface">
                                {activeMood.label}
                              </h4>
                              <p className="text-body-sm text-on-surface-variant">
                                {selectedFriend ? friendName(selectedFriend) : t('calendar.myEntry')}
                              </p>
                            </div>
                          </div>

                          {/* Text Note */}
                          <div className="rounded-lg bg-surface-container-low/60 p-md border border-outline-variant/10">
                            <p className="whitespace-pre-wrap text-body-md text-on-surface leading-relaxed">
                              {activeEntry.text || <span className="italic text-on-surface-variant/60">{t('home.noNote')}</span>}
                            </p>
                          </div>

                          <SupportPreferenceNote value={activeEntry.support_preference} />
                          {/* Badges & Media */}
                          {activeEntry.tags?.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {activeEntry.tags.map((tag) => (
                                <span key={tag} className="rounded-md bg-primary-container/60 px-3 py-1 text-label-md font-semibold text-primary">
                                  #{getLocalizedTag(tag, t)}
                                </span>
                              ))}
                            </div>
                          )}

                          {activeEntry.photo_url && (
                            <div className="overflow-hidden rounded-lg">
                              <ImageWithSkeleton
                                src={activeEntry.photo_url}
                                alt={`Photo for ${formattedDateStr}`}
                                className="w-full h-auto rounded-lg object-contain"
                                skeletonHeightClass="h-48"
                              />
                            </div>
                          )}

                          {activeEntry.audio_url && (
                            <VoiceNotePlayer audioUrl={activeEntry.audio_url} duration={activeEntry.audio_duration} />
                          )}
                        </div>
                      ) : isFutureDate ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center text-on-surface-variant/50 space-y-3">
                          <span className="material-symbols-outlined text-[44px]">event_busy</span>
                          <p className="text-body-md font-medium">
                            {t('calendar.futureDateInfo')}
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
                          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant/40">
                            <span className="material-symbols-outlined text-[28px]">edit_calendar</span>
                          </span>
                          <div className="space-y-1">
                            <p className="text-body-lg font-semibold text-on-surface">
                              {t('calendar.noEntryForDate')}
                            </p>
                            <p className="text-body-sm text-on-surface-variant">
                              {t('calendar.clickToAddNote')}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Bottom Action for inspect panel */}
                    {!selectedFriend && !isFutureDate && (
                      <div className="pt-4 border-t border-outline-variant/30">
                        <Link
                          to={`/entries/new?date=${activeDateStr}`}
                          className="flex items-center justify-center gap-2 w-full rounded-full bg-primary py-3 px-6 text-label-lg font-bold text-on-primary shadow-subtle hover:opacity-95 active:scale-[0.98] transition-all"
                        >
                          <span className="material-symbols-outlined text-[20px]">
                            {activeEntry ? "edit" : "add"}
                          </span>
                          <span>
                            {activeEntry ? t('common.edit') : isTodayDate ? t('home.journalToday') : t('calendar.journalForDate')}
                          </span>
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {error && (
            <ErrorNotice error={error} onRetry={() => failedQuery.refetch()} retrying={failedQuery.isFetching} />
          )}
        </section>
      ) : (
        <section
          className="px-container-margin touch-pan-y space-y-md"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Weekly Mood Wave Sparkline */}
          <WeeklyMoodWave days={days} entriesByDate={entriesByDate} weekdays={weekdays} t={t} isFriend={Boolean(selectedFriend)} />
          {reflection && (
            <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant/20 p-md">
              <h2 className="text-label-md text-on-surface-variant">{t("calendar.reflection.title")}</h2>
              <p className="mt-xs text-body-lg break-words">
                {t(`calendar.reflection.${reflection.key}`, reflection.tag ? {
                  first: formatDateLocale(reflection.dates[0], { weekday: "long" }),
                  second: formatDateLocale(reflection.dates[1], { weekday: "long" }),
                  tag: getLocalizedTag(reflection.tag, t),
                } : {})}
              </p>
              {reflection.dates.length > 0 && (
                <div className="mt-xs flex flex-wrap gap-xs">
                  {reflection.dates.map((date) => (
                    <button key={date} type="button" onClick={() => openDay(date)}
                      className="min-h-11 rounded-full bg-primary-container px-4 text-label-md text-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                      {formatDateLocale(date)}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Weekly Day-by-Day Flow */}
          <div className="space-y-sm select-none">
            <div className="flex items-center justify-between px-1 pb-xs">
              <h3 className="text-label-lg font-bold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[20px] text-primary">view_day</span>
                {t('calendar.weeklyFlow')}
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-sm">
              {days.map(({ date }) => {
                const dateKey = formatDate(date);
                const entry = entriesByDate[dateKey];
                const mood = entry && getMoodInfo(entry.mood, t);
                const todayKey = getLocalDate();
                const today = dateKey === todayKey;
                const future = dateKey > todayKey;
                const weekdayName = date.toLocaleDateString(dateLocale, { weekday: "short" });

                const cardContent = (
                  <div
                    className={`group relative flex items-center justify-between rounded-[24px] p-md transition-all duration-200 ${
                      today
                        ? "bg-surface-container-lowest ring-2 ring-primary cloud-shadow"
                        : "bg-surface-container-lowest cloud-shadow hover:bg-surface-container-low/60"
                    } ${future ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-center gap-md flex-1 min-w-0">
                      {/* Date Box */}
                      <div
                        className={`flex flex-col items-center justify-center rounded-2xl px-3 py-2 min-w-[54px] shrink-0 transition-colors ${
                          today
                            ? "bg-primary text-on-primary font-bold shadow-subtle"
                            : "bg-surface-container-low text-on-surface"
                        }`}
                      >
                        <span className="text-overline uppercase tracking-wider opacity-80 leading-tight">
                          {weekdayName}
                        </span>
                        <span className="text-headline-sm font-bold leading-tight mt-0.5">
                          {date.getDate()}
                        </span>
                      </div>

                      {/* Mood & Entry Info */}
                      {entry ? (
                        <div className="flex items-center gap-md flex-1 min-w-0">
                          <span
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${mood.bg} ${
                              today ? "ring-2 ring-primary/40" : ""
                            }`}
                          >
                            <MoodIcon mood={entry.mood} className="text-[26px]" />
                          </span>
                          <div className="flex flex-col flex-1 min-w-0">
                            <div className="flex items-center gap-xs">
                              <span className="text-label-lg font-bold text-on-surface">
                                {mood.label}
                              </span>
                              {!selectedFriend && entry.is_hidden ? (
                                <span
                                  className="material-symbols-outlined text-[14px] text-on-surface-variant"
                                  title={t('common.hiddenFromFriends')}
                                >
                                  lock
                                </span>
                              ) : !selectedFriend && entry.has_custom_visibility ? (
                                <span
                                  className="material-symbols-outlined text-[14px] text-primary"
                                  title={t('addEntry.customVisibilityBadge')}
                                >
                                  group
                                </span>
                              ) : null}
                              {today && (
                                <span className="ml-auto sm:ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-overline font-bold text-primary">
                                  {t('common.today').toUpperCase()}
                                </span>
                              )}
                            </div>
                            {entry.text ? (
                              <p className="text-body-sm text-on-surface-variant truncate mt-0.5">
                                {entry.text}
                              </p>
                            ) : (
                              <p className="text-body-sm text-on-surface-variant/50 italic mt-0.5">
                                {t('home.noNote')}
                              </p>
                            )}
                            {/* Badges for tags, photos, audio */}
                            {(entry.tags?.length > 0 || entry.photo_url || entry.audio_url) && (
                              <div className="flex items-center gap-xs mt-1.5 flex-wrap">
                                {entry.tags?.slice(0, 3).map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-md bg-surface-container-high px-2 py-0.5 text-label-sm font-medium text-on-surface-variant"
                                  >
                                    #{getLocalizedTag(tag, t)}
                                  </span>
                                ))}
                                {entry.photo_url && (
                                  <span className="flex items-center gap-1 rounded-md bg-surface-container-high px-2 py-0.5 text-label-sm text-on-surface-variant">
                                    <span className="material-symbols-outlined text-[14px]">image</span>
                                    <span>{t('addEntry.photo')}</span>
                                  </span>
                                )}
                                {entry.audio_url && (
                                  <span className="flex items-center gap-1 rounded-md bg-surface-container-high px-2 py-0.5 text-label-sm text-on-surface-variant">
                                    <span className="material-symbols-outlined text-[14px]">mic</span>
                                    <span>{t('addEntry.voiceNote')}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : future ? (
                        <div className="flex items-center gap-md flex-1 min-w-0 py-1">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-container-low/50 border border-outline-variant/10 text-on-surface-variant/30">
                            <span className="material-symbols-outlined text-[22px]">event</span>
                          </span>
                          <span className="text-body-sm font-medium text-on-surface-variant/40">
                            —
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-md flex-1 min-w-0">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-container border border-outline-variant/20 text-on-surface-variant/50 group-hover:bg-surface-container-high group-hover:text-primary transition-colors">
                            <span className="material-symbols-outlined text-[22px]">add</span>
                          </span>
                          <div className="flex flex-col flex-1 min-w-0">
                            <span className="text-body-md font-medium text-on-surface">
                              {today ? t('home.journalToday') : t('calendar.journalForDate')}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Action Chevron */}
                    {!future && (
                      <div className="shrink-0 ml-xs">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant group-hover:bg-primary-container group-hover:text-primary transition-colors">
                          <span className="material-symbols-outlined text-[18px]">
                            {entry ? "chevron_right" : "add"}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                );

                if (future) {
                  return <div key={dateKey}>{cardContent}</div>;
                }

                return (
                  <button
                    key={dateKey}
                    type="button"
                    onClick={() => openDay(dateKey)}
                    className="w-full text-left active:scale-[0.98] transition-transform"
                  >
                    {cardContent}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <ErrorNotice error={error} onRetry={() => failedQuery.refetch()} retrying={failedQuery.isFetching} />
          )}
        </section>
      )}
      </>}

      {inspectorOpen && selectedDate && createPortal(
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-on-surface/40 p-0 sm:p-container-margin backdrop-blur-xs animate-in fade-in duration-200"
          role="presentation"
          onMouseDown={closeInspector}
        >
          <article
            ref={inspectorRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-inspector-title"
            onMouseDown={(event) => event.stopPropagation()}
            className={`w-full max-w-md max-h-[85vh] overflow-y-auto rounded-t-xxl sm:rounded-xxl bg-surface-container-lowest border border-outline-variant/15 p-lg pb-[max(2rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))] shadow-modal select-none ${inspectorSlideAnim}`}
          >
            {(() => {
              const activeDateStr = selectedDate || getLocalDate();
              const activeEntry = entriesByDate[activeDateStr];
              const activeMood = activeEntry && getMoodInfo(activeEntry.mood, t);
              const isFutureDate = activeDateStr > getLocalDate();
              const isTodayDate = activeDateStr === getLocalDate();
              const formattedDateStr = formatDateLocale(activeDateStr);
              const dayQuery = isMultiMonthWeek && activeDateStr.slice(0, 7) === weekEndMonthKey
                ? activeEndEntriesQuery : activeEntriesQuery;

              return (
                <div className="space-y-md">
                  <div className="flex items-center justify-between border-b border-outline-variant/30 pb-sm">
                    <div className="flex items-center gap-xs">
                      <button
                        type="button"
                        onClick={() => navigateInspectorDate(-1)}
                        disabled={viewMode === "week" && activeDateStr <= formatDate(weekStart)}
                        aria-label="Previous day"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container active:scale-95 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                      </button>

                      <div className="flex items-center gap-sm">
                        {selectedFriend && <FriendAvatar friend={selectedFriend} />}
                        <div>
                          <span className="text-overline text-on-surface-variant/70">
                            {selectedFriend ? friendName(selectedFriend) : isTodayDate ? t('common.today') : t('calendar.inspectorDate')}
                          </span>
                          <h3 id="mobile-inspector-title" className="text-headline-lg-mobile font-bold text-on-surface">
                            {formattedDateStr}
                          </h3>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigateInspectorDate(1)}
                        disabled={viewMode === "week" && activeDateStr >= formatDate(weekEnd)}
                        aria-label="Next day"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container active:scale-95 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      aria-label={t('common.close')}
                      onClick={() => {
                        haptics.selection();
                        closeInspector();
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container transition-colors"
                    >
                      <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                  </div>

                  {dayQuery.isLoading ? (
                    <p role="status">{t("common.loading")}</p>
                  ) : dayQuery.isError && !activeEntry ? (
                    <ErrorNotice error={dayQuery.error} onRetry={() => dayQuery.refetch()} retrying={dayQuery.isFetching} />
                  ) : activeEntry ? (
                    <div className="space-y-md">
                      <div className="flex items-center gap-md">
                        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${activeMood.bg}`}>
                          <MoodIcon mood={activeEntry.mood} className="text-[32px]" />
                        </span>
                        <div>
                          <h4 className="text-headline-sm font-bold text-on-surface">
                            {activeMood.label}
                          </h4>
                          <p className="text-body-sm text-on-surface-variant">
                            {selectedFriend ? friendName(selectedFriend) : t('calendar.myEntry')}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-surface-container-low/50 p-md">
                        <p className="whitespace-pre-wrap text-body-md text-on-surface leading-relaxed">
                          {activeEntry.text || <span className="italic text-on-surface-variant/60">{t('home.noNote')}</span>}
                        </p>
                      </div>

                      <SupportPreferenceNote value={activeEntry.support_preference} />
                      {activeEntry.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-xs">
                          {activeEntry.tags.map((tag) => (
                            <span key={tag} className="rounded-xl bg-primary-container/60 px-sm py-xs text-label-md font-semibold text-primary">
                              #{getLocalizedTag(tag, t)}
                            </span>
                          ))}
                        </div>
                      )}

                      {activeEntry.photo_url && (
                        <div className="overflow-hidden rounded-2xl">
                          <ImageWithSkeleton
                            src={activeEntry.photo_url}
                            alt={`Photo for ${formattedDateStr}`}
                            className="w-full h-auto rounded-2xl object-contain"
                            skeletonHeightClass="h-48"
                          />
                        </div>
                      )}

                      {activeEntry.audio_url && (
                        <VoiceNotePlayer audioUrl={activeEntry.audio_url} duration={activeEntry.audio_duration} />
                      )}
                    </div>
                  ) : isFutureDate ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center text-on-surface-variant/50 space-y-2">
                      <span className="material-symbols-outlined text-[40px]">event_busy</span>
                      <p className="text-body-md font-medium">
                        {t('calendar.futureDateInfo')}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-8 text-center space-y-3">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant/40">
                        <span className="material-symbols-outlined text-[28px]">{selectedFriend ? 'event_busy' : 'edit_calendar'}</span>
                      </span>
                      <div className="space-y-1">
                        <p className="text-body-lg font-semibold text-on-surface">
                          {t('calendar.noEntryForDate')}
                        </p>
                        {!selectedFriend && (
                          <p className="text-body-sm text-on-surface-variant">
                            {t('calendar.clickToAddNote')}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {!friendIdParam && !isFutureDate && (activeEntry || dayQuery.isSuccess) && (
                    <div className="pt-md border-t border-outline-variant/30">
                      <Link
                        to={`/entries/new?date=${activeDateStr}`}
                        state={viewMode === "week" || dateParam ? { returnToDiary: true } : undefined}
                        className="flex items-center justify-center gap-2 w-full rounded-2xl bg-primary py-3.5 px-6 text-label-lg font-bold text-on-primary shadow-sm hover:opacity-95 transition-opacity"
                      >
                        <span className="material-symbols-outlined text-[20px]">
                          {activeEntry ? "edit" : "add"}
                        </span>
                        <span>
                          {activeEntry ? t('common.edit') : isTodayDate ? t('home.journalToday') : t('calendar.journalForDate')}
                        </span>
                      </Link>
                    </div>
                  )}
                </div>
              );
            })()}
          </article>
        </div>,
        document.body
      )}

      </main>
    </AppLayout>
  );
}

function capitalizeFirstLetter(string) {
  if (!string) return '';
  return string.charAt(0).toUpperCase() + string.slice(1);
}

function friendName(friend) {
  return friend.display_name || friend.username;
}

function FriendAvatar({ friend, size = "default" }) {
  const dimensions = size === "large" ? "h-12 w-12" : "h-10 w-10";
  if (friend.avatar_url) return <img src={friend.avatar_url} alt="" className={`${dimensions} rounded-full border-2 border-primary-container object-cover`} />;
  return <span className={`${dimensions} flex items-center justify-center rounded-full bg-secondary-container font-bold text-on-secondary-container`}>{friendName(friend).slice(0, 1).toUpperCase()}</span>;
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date, amount) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function startOfWeek(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const offset = (day + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

function addWeeks(date, amount) {
  const d = new Date(date);
  d.setDate(d.getDate() + amount * 7);
  return d;
}

function addDays(date, amount) {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  return d;
}

function getWeekDays(weekStart) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

function calendarDays(month) {
  const first = startOfMonth(month);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + index,
    );
    return { date, currentMonth: date.getMonth() === month.getMonth() };
  });
}

function formatWeekHeader(start, end, locale = 'en-US') {
  const startMonth = start.toLocaleDateString(locale, { month: "short" });
  const endMonth = end.toLocaleDateString(locale, { month: "short" });
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();

  if (startYear !== endYear) {
    return `${startMonth} ${start.getDate()}, ${startYear} – ${endMonth} ${end.getDate()}, ${endYear}`;
  }
  if (start.getMonth() !== end.getMonth()) {
    return `${startMonth} ${start.getDate()} – ${endMonth} ${end.getDate()}, ${startYear}`;
  }
  return `${startMonth} ${start.getDate()} – ${end.getDate()}, ${startYear}`;
}

function formatMonth(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatDate(date) {
  return `${formatMonth(date)}-${String(date.getDate()).padStart(2, "0")}`;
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

function WeeklyMoodWave({ days, entriesByDate, weekdays, t, isFriend }) {
  const points = [];
  let loggedCount = 0;
  let moodSum = 0;

  days.forEach(({ date }, index) => {
    const dateKey = formatDate(date);
    const entry = entriesByDate[dateKey];
    const x = 24 + index * ((320 - 48) / 6);
    if (entry && entry.mood) {
      loggedCount++;
      moodSum += entry.mood;
      const y = 70 - ((entry.mood - 1) / 4) * 50;
      points.push({ x, y, mood: entry.mood, date, hasEntry: true });
    } else {
      points.push({ x, y: 70, mood: null, date, hasEntry: false });
    }
  });

  const avgMood = loggedCount > 0 ? (moodSum / loggedCount).toFixed(1) : null;
  const roundedAvg = avgMood ? Math.round(Number(avgMood)) : null;
  const avgMoodInfo = roundedAvg ? getMoodInfo(roundedAvg, t) : null;
  const loggedPoints = points.filter((p) => p.hasEntry);
  const pathD = loggedPoints.length > 1 ? getSmoothPath(loggedPoints) : "";

  const areaD =
    loggedPoints.length > 1
      ? `${pathD} L ${loggedPoints[loggedPoints.length - 1].x},80 L ${loggedPoints[0].x},80 Z`
      : "";

  return (
    <div className="rounded-[24px] bg-surface-container-lowest p-md cloud-shadow">
      <div className="flex items-center justify-between mb-xs gap-2">
        <div className="min-w-0">
          <h3 className="text-label-lg font-bold text-on-surface flex items-center gap-1.5">
            <span className="material-symbols-outlined text-primary text-[20px]">show_chart</span>
            {t('home.thisWeekMood')}
          </h3>
          <p className="text-label-sm text-on-surface-variant/70">
            {loggedCount} / 7
          </p>
        </div>
        <div className="flex items-center gap-sm shrink-0">
          {avgMood && avgMoodInfo && (
            <div className={`flex items-center gap-1.5 rounded-full px-3.5 py-1 min-w-fit shrink-0 whitespace-nowrap shadow-subtle ${avgMoodInfo.bg}`}>
              <MoodIcon mood={roundedAvg} className="text-[18px] shrink-0" />
              <span className="text-label-lg font-bold text-on-surface">{avgMood}</span>
              <span className="text-label-sm opacity-70 text-on-surface-variant whitespace-nowrap">/ 5</span>
            </div>
          )}
          {!isFriend && (
            <Link
              to="/stats"
              className="flex items-center gap-1 rounded-full bg-surface-container-low px-2.5 py-1 text-label-sm font-bold text-primary hover:bg-primary-container/40 transition-colors shrink-0"
              title={t('stats.title')}
            >
              <span className="material-symbols-outlined text-[16px]">equalizer</span>
              <span className="hidden sm:inline">{t('stats.title')}</span>
            </Link>
          )}
        </div>
      </div>

      <div className="relative w-full pt-1">
        <svg viewBox="0 0 320 95" className="w-full overflow-visible">
          <defs>
            <linearGradient id="moodWaveGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--color-primary))" stopOpacity="0.22" />
              <stop offset="100%" stopColor="rgb(var(--color-primary))" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line x1="20" y1="20" x2="300" y2="20" stroke="currentColor" strokeDasharray="3 3" className="text-outline-variant/30" strokeWidth="1" />
          <line x1="20" y1="45" x2="300" y2="45" stroke="currentColor" strokeDasharray="3 3" className="text-outline-variant/30" strokeWidth="1" />
          <line x1="20" y1="70" x2="300" y2="70" stroke="currentColor" strokeDasharray="3 3" className="text-outline-variant/30" strokeWidth="1" />

          {/* Area Fill */}
          {loggedPoints.length > 1 && <path d={areaD} fill="url(#moodWaveGrad)" />}

          {/* Line */}
          {loggedPoints.length > 1 && (
            <path
              d={pathD}
              fill="none"
              stroke="rgb(var(--color-primary))"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Single Point Halo */}
          {loggedPoints.length === 1 && (
            <g>
              <circle
                cx={loggedPoints[0].x}
                cy={loggedPoints[0].y}
                r="14"
                fill="rgb(var(--color-primary))"
                opacity="0.18"
              />
              <circle
                cx={loggedPoints[0].x}
                cy={loggedPoints[0].y}
                r="20"
                fill="none"
                stroke="rgb(var(--color-primary))"
                strokeWidth="1.5"
                strokeDasharray="2 2"
                opacity="0.3"
              />
            </g>
          )}

          {/* Points */}
          {points.map((p, i) => (
            <g key={i}>
              {p.hasEntry ? (
                <>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="6"
                    fill="rgb(var(--color-surface-container-lowest))"
                    stroke="rgb(var(--color-primary))"
                    strokeWidth="3"
                  />
                  <circle cx={p.x} cy={p.y} r="2.5" fill="rgb(var(--color-primary))" />
                </>
              ) : (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="3.5"
                  className="fill-surface-container-high stroke-outline-variant/40"
                  strokeWidth="1.5"
                />
              )}
              <text
                x={p.x}
                y="90"
                textAnchor="middle"
                className="fill-on-surface-variant/70 text-[10px] font-medium"
              >
                {weekdays[i]}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
