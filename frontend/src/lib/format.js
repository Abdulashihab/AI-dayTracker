const INR = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

const INR_COMPACT = new Intl.NumberFormat('en-IN', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

export function formatINR(value, { compact = false } = {}) {
  const num = Number(value || 0)
  const formatted = compact ? INR_COMPACT.format(num) : INR.format(num)
  return `₹${formatted}`
}

export function formatNumber(value, digits = 0) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  })
}

export function formatHours(value) {
  const num = Number(value || 0)
  return `${num.toFixed(num % 1 === 0 ? 0 : 1)}h`
}

export function todayISO() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

export function monthISO(iso = todayISO()) {
  return iso.slice(0, 7)
}

export function shiftDays(iso, delta) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

export function formatDate(iso, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '—'
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return String(iso)
  return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }).format(d)
}

export function relativeDate(iso) {
  if (!iso) return '—'
  const today = todayISO()
  if (iso === today) return 'Today'
  if (iso === shiftDays(today, -1)) return 'Yesterday'
  if (iso === shiftDays(today, 1)) return 'Tomorrow'
  return formatDate(iso, { day: 'numeric', month: 'short' })
}

export function daysUntil(iso) {
  if (!iso) return null
  return Math.round(
    (new Date(`${iso}T12:00:00Z`) - new Date(`${todayISO()}T12:00:00Z`)) / 86400000,
  )
}

export function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    }).format(new Date()),
  )
  if (hour < 5) return 'Good night'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  if (hour < 21) return 'Good evening'
  return 'Good night'
}

export function firstName(name, fallback = 'there') {
  const clean = String(name || '').trim()
  return clean ? clean.split(/\s+/)[0] : fallback
}

export function cleanDietScore(logs = []) {
  if (!logs.length) return 0
  const clean = logs.filter((l) => l.clean_diet).length
  return Math.round((clean / logs.length) * 100)
}

export function isoTodayOrPast(iso) {
  return String(iso || '') <= todayISO()
}
