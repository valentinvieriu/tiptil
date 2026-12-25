const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** How long ago something was, in the largest unit that fits: "3 days ago", "yesterday". */
export const describeAge = (time: number, now: number = Date.now()): string => {
  const age = Math.max(0, now - time)
  if (age < 2 * MINUTE) return 'just now'
  const words = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  if (age < HOUR) return words.format(-Math.floor(age / MINUTE), 'minute')
  if (age < DAY) return words.format(-Math.floor(age / HOUR), 'hour')
  return words.format(-Math.floor(age / DAY), 'day')
}
