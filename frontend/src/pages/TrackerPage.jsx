import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  Filter,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { api } from '../lib/api'
import { MODULES } from '../lib/constants'
import {
  cleanDietScore,
  formatDate,
  formatHours,
  formatINR,
  formatNumber,
  monthISO,
  relativeDate,
  todayISO,
} from '../lib/format'
import { useData } from '../context/DataContext'

const FILTER_MODES = [
  { id: 'all', label: 'All Time' },
  { id: 'date', label: 'By Date' },
  { id: 'month', label: 'By Month' },
  { id: 'range', label: 'Date Range' },
]

const AI_EVAL_STYLES = {
  good: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  alert: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
}

function AiEvaluationNote({ evaluation }) {
  if (!evaluation) return null
  const rating = evaluation.rating || 'warning'
  const style = AI_EVAL_STYLES[rating] || AI_EVAL_STYLES.warning
  const label = String(rating).charAt(0).toUpperCase() + String(rating).slice(1)
  return (
    <div className="mt-1.5 rounded-xl border border-white/[0.07] bg-[#0B1220]/70 p-2.5">
      <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${style}`}>
        {label}
      </span>
      {evaluation.feedback && <p className="mt-1.5 text-[11px] text-slate-300">{evaluation.feedback}</p>}
      {evaluation.action_tip && <p className="mt-1 text-[10px] text-slate-500">{evaluation.action_tip}</p>}
    </div>
  )
}

export default function TrackerPage({ moduleKey, onQuickAdd }) {
  const spec = MODULES[moduleKey]
  const Icon = spec.icon
  const { bump, refreshKey } = useData()
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('month')
  const [dateValue, setDateValue] = useState(todayISO())
  const [monthValue, setMonthValue] = useState(monthISO())
  const [fromDate, setFromDate] = useState(`${monthISO()}-01`)
  const [toDate, setToDate] = useState(todayISO())
  const [search, setSearch] = useState('')
  const [deleting, setDeleting] = useState(null)

  const query = useMemo(() => {
    const params = new URLSearchParams({ limit: '500' })
    if (mode === 'date' && dateValue) params.set('date', dateValue)
    if (mode === 'month' && monthValue) params.set('month', monthValue)
    if (mode === 'range') {
      if (fromDate) params.set('from_date', fromDate)
      if (toDate) params.set('to_date', toDate)
    }
    return params.toString()
  }, [mode, dateValue, monthValue, fromDate, toDate])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get(`/${moduleKey}?${query}`)
      setLogs(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [moduleKey, query])

  useEffect(() => { load() }, [load, refreshKey])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return logs
    return logs.filter((doc) =>
      Object.values(doc).some((v) => String(v ?? '').toLowerCase().includes(term)),
    )
  }, [logs, search])

  const stats = useMemo(() => {
    const sum = (fn) => logs.reduce((s, d) => s + Number(fn(d) || 0), 0)
    switch (moduleKey) {
      case 'work_logs':
        return [
          { label: 'Total Duty', value: `${formatNumber(sum((d) => d.actual_hours), 1)}h` },
          { label: 'Overtime', value: `${formatNumber(sum((d) => d.overtime_hours), 1)}h` },
          { label: 'Entries', value: formatNumber(logs.length) },
        ]
      case 'study_logs':
        return [
          { label: 'Total Study', value: `${formatNumber(sum((d) => d.hours), 1)}h` },
          { label: 'Goals Done', value: formatNumber(logs.filter((d) => d.completed).length) },
          { label: 'Sessions', value: formatNumber(logs.length) },
        ]
      case 'walk_logs':
        return [
          { label: 'Total Distance', value: `${formatNumber(sum((d) => d.distance_km), 1)} km` },
          { label: 'Total Steps', value: formatNumber(sum((d) => d.steps)) },
          { label: 'Walks', value: formatNumber(logs.length) },
        ]
      case 'budget_logs': {
        const income = sum((d) => d.type === 'income' ? d.amount_inr : 0)
        const expense = sum((d) => d.type === 'expense' ? d.amount_inr : 0)
        return [
          { label: 'Income', value: formatINR(income) },
          { label: 'Expenses', value: formatINR(expense) },
          { label: 'Net Left', value: formatINR(income - expense) },
        ]
      }
      case 'fitness_logs': {
        const latest = [...logs].filter((d) => d.weight_kg).sort((a, b) => (a.date || '').localeCompare(b.date || '')).slice(-1)[0]
        return [
          { label: 'Latest Weight', value: latest ? `${latest.weight_kg} kg` : '—' },
          { label: 'Avg Workout', value: `${formatNumber(logs.length ? sum((d) => d.workout_mins) / logs.length : 0)} min` },
          { label: 'Clean Diet', value: `${cleanDietScore(logs)}%` },
        ]
      }
      case 'doctor_visits': {
        const today = todayISO()
        const upcoming = logs.filter((d) => d.next_followup_date && d.next_followup_date >= today).length
        return [
          { label: 'Visits', value: formatNumber(logs.length) },
          { label: 'Upcoming Follow-ups', value: formatNumber(upcoming) },
          { label: 'With Prescriptions', value: formatNumber(logs.filter((d) => d.prescription_notes).length) },
        ]
      }
      case 'project_logs':
        return [
          { label: 'Total Project Hours', value: `${formatNumber(sum((d) => d.hours), 1)}h` },
          { label: 'Completed Tasks', value: formatNumber(logs.filter((d) => d.status === 'completed').length) },
          { label: 'In Progress / Blocked', value: `${formatNumber(logs.filter((d) => d.status === 'in_progress').length)} / ${formatNumber(logs.filter((d) => d.status === 'blocked').length)}` },
        ]
      default:
        return []
    }
  }, [logs, moduleKey])

  async function handleDelete(id) {
    setDeleting(id)
    try {
      await api.delete(`/${moduleKey}/${id}`)
      bump()
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${spec.bg} ${spec.text} ring-1 ring-white/10`}>
            <Icon className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold text-white">{spec.label}</h1>
              <span className="chip text-[10px]">{spec.key}</span>
            </div>
            <p className="text-xs text-slate-500">{spec.description}</p>
          </div>
        </div>
        <button onClick={() => onQuickAdd(moduleKey)} className="btn-primary">
          <Plus className="h-4 w-4" /> Add {spec.short}
        </button>
      </div>

      {/* Summary stats */}
      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="glass-card p-4">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{s.label}</div>
            <div className="mt-1.5 font-display text-2xl font-extrabold text-white">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="glass-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400">
            <Filter className="h-3.5 w-3.5" /> Filter
          </div>
          {FILTER_MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                mode === m.id
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
          <div className="relative ml-auto w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search entries…"
              className="glass-input py-2 pl-9 pr-8 text-xs"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {(mode !== 'all' || search) && (
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-3">
            {mode === 'date' && (
              <label className="flex items-center gap-2 text-xs text-slate-400">
                <Calendar className="h-3.5 w-3.5" /> Date
                <input type="date" value={dateValue} onChange={(e) => setDateValue(e.target.value)} className="glass-input w-auto py-1.5 text-xs" />
              </label>
            )}
            {mode === 'month' && (
              <label className="flex items-center gap-2 text-xs text-slate-400">
                <Calendar className="h-3.5 w-3.5" /> Month
                <input type="month" value={monthValue} onChange={(e) => setMonthValue(e.target.value)} className="glass-input w-auto py-1.5 text-xs" />
              </label>
            )}
            {mode === 'range' && (
              <>
                <label className="flex items-center gap-2 text-xs text-slate-400">From
                  <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="glass-input w-auto py-1.5 text-xs" />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-400">To
                  <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="glass-input w-auto py-1.5 text-xs" />
                </label>
              </>
            )}
            <button onClick={load} className="btn-ghost ml-auto px-2 py-1.5 text-xs">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      {/* Entries */}
      {loading ? (
        <div className="glass-card flex items-center justify-center gap-2 p-14 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" /> Loading entries…
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card flex flex-col items-center justify-center gap-3 p-14 text-center">
          <div className={`flex h-14 w-14 items-center justify-center rounded-2xl ${spec.bg} ${spec.text}`}>
            <Icon className="h-7 w-7" />
          </div>
          <h3 className="font-display text-base font-bold text-white">No {spec.label.toLowerCase()} entries found</h3>
          <p className="max-w-sm text-xs text-slate-500">
            {search || mode !== 'all' ? 'Try adjusting your filters, or add a new entry.' : `Add your first ${spec.label.toLowerCase()} log to start building momentum.`}
          </p>
          <button onClick={() => onQuickAdd(moduleKey)} className="btn-primary mt-1 text-xs">
            <Plus className="h-4 w-4" /> Add {spec.short}
          </button>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="glass-card hidden overflow-hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.02] text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Summary</th>
                  <th className="px-5 py-3.5">Details</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filtered.map((doc) => {
                  const pills = spec.pills(doc)
                  const extraNotes = doc.notes || doc.note || doc.meals_summary || doc.prescription_notes || doc.reason || doc.task_summary
                  return (
                    <tr key={doc.id} className="transition hover:bg-white/[0.03]">
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div className="font-semibold text-white">{formatDate(doc[spec.dateField], { day: 'numeric', month: 'short' })}</div>
                        <div className="text-[11px] text-slate-500">{relativeDate(doc[spec.dateField])}</div>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-100">{spec.summary(doc)}</td>
                      <td className="max-w-xs px-5 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {pills.map((p, i) => <span key={i} className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-300">{p}</span>)}
                          {extraNotes && <span className="block w-full truncate text-[11px] text-slate-500" title={extraNotes}>{extraNotes}</span>}
                        </div>
                        <AiEvaluationNote evaluation={doc.ai_evaluation} />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <button onClick={() => onQuickAdd(moduleKey, doc)} className="btn-ghost p-2 hover:text-emerald-300" title="Edit">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(doc.id)}
                          disabled={deleting === doc.id}
                          className="btn-ghost p-2 hover:text-rose-400"
                          title="Delete"
                        >
                          {deleting === doc.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((doc) => {
              const pills = spec.pills(doc)
              const extraNotes = doc.notes || doc.note || doc.meals_summary || doc.prescription_notes || doc.reason || doc.task_summary
              return (
                <div key={doc.id} className="glass-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">{formatDate(doc[spec.dateField])} · {relativeDate(doc[spec.dateField])}</div>
                      <div className="mt-1 text-sm font-bold text-white">{spec.summary(doc)}</div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button onClick={() => onQuickAdd(moduleKey, doc)} className="btn-ghost p-1.5"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => handleDelete(doc.id)} disabled={deleting === doc.id} className="btn-ghost p-1.5 hover:text-rose-400">
                        {deleting === doc.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  {(pills.length > 0 || extraNotes) && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {pills.map((p, i) => <span key={i} className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-300">{p}</span>)}
                      {extraNotes && <p className="w-full text-xs text-slate-500">{extraNotes}</p>}
                    </div>
                  )}
                  <AiEvaluationNote evaluation={doc.ai_evaluation} />
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
