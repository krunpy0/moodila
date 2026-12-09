import { api } from './client'

export async function getWrapped(year, compareYear, signal) {
  const params = new URLSearchParams()
  if (year) params.set('year', String(year))
  if (compareYear) params.set('compare_year', String(compareYear))
  const query = params.toString()
  return api(`/stats/wrapped${query ? `?${query}` : ''}`, { signal })
}