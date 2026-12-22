// Calendar arithmetic stays independent of the device time zone and daylight saving.
export function absenceDates(now = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Beirut' }).format(now)
  const date = new Date(today + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() - 7)
  return { today, earliest: date.toISOString().slice(0, 10) }
}
