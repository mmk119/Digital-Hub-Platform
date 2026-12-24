// Format absence dates consistently in the table and details panel.
export function formatDate(date: string) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

// Format single-day and multi-day absence requests.
export function formatDateRange(startDate: string, endDate: string) {
  if (startDate === endDate) {
    return formatDate(startDate)
  }

  return `${formatDate(startDate)} to ${formatDate(endDate)}`
}

// Preserve Beirut wall clock time regardless of the browser's timezone.
export function formatSentTime(createdAt: string) {
  const normalized = createdAt.replace(' ', 'T')
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized)

  return new Date(hasTimezone ? normalized : normalized + 'Z').toLocaleString('en-US', {
    timeZone: hasTimezone ? 'Asia/Beirut' : 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}
