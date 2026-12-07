export function parseCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '') || value.startsWith('0000-')) return null
  const date = new Date(`${value}T12:00:00`)
  const [year, month, day] = value.split('-').map(Number)
  return date.getFullYear() === year && date.getMonth() + 1 === month && date.getDate() === day ? date : null
}

export function calendarDateLink(date) {
  return `/calendar?date=${date}`
}

export function statsSearchLink(filters) {
  return `/entries/search?${new URLSearchParams(filters)}`
}

export function statsPointLink(date) {
  if (date.length !== 7) return calendarDateLink(date)
  const [year, month] = date.split('-').map(Number)
  const lastDay = new Date(year, month, 0).getDate()
  return statsSearchLink({ from: `${date}-01`, to: `${date}-${lastDay}` })
}

// Entries arrive in calendar order, one per day.
export function weeklyReflection(entries, isCurrentWeek) {
  if (!entries.length) return isCurrentWeek ? { key: 'empty', dates: [] } : null
  if (entries.length === 1) return { key: 'single', dates: [entries[0].date] }

  let bestPair = null
  for (let latest = entries.length - 1; latest > 0; latest--) {
    const newer = entries[latest]
    for (let earlier = latest - 1; earlier >= 0; earlier--) {
      const older = entries[earlier]
      const difference = Math.abs(newer.mood - older.mood)
      if (difference <= (bestPair?.difference ?? 0)) continue
      const tag = (older.tags ?? []).filter((value) => newer.tags?.includes(value)).sort()[0]
      if (tag) bestPair = { key: 'pair', dates: [older.date, newer.date], tag, difference }
    }
  }
  return bestPair ?? { key: 'general', dates: [entries[0].date, entries.at(-1).date] }
}
