import React, { useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import { api } from '../lib/api'
import { notifyAiCoach } from '../lib/aiCoachEvents'
import { EXAMPLE_PROMPTS, MODULES } from '../lib/constants'
import { todayISO } from '../lib/format'
import { useData } from '../context/DataContext'

function PreviewItem({ item, index, onChange, onRemove }) {
  const spec = MODULES[item.module]
  const Icon = spec?.icon || Sparkles
  if (!spec) return null

  const visibleFields = spec.fields.filter(
    (f) => item.data[f.name] !== undefined || ['date', 'visit_date'].includes(f.name),
  )

  function updateField(fieldName, value) {
    onChange(index, { ...item, data: { ...item.data, [fieldName]: value } })
  }

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0B1220]/90 p-3.5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${spec.bg} ${spec.text}`}>
            <Icon className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-semibold text-white">{spec.label}</span>
          <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-500">{item.module}</span>
        </div>
        <button onClick={() => onRemove(index)} className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400" title="Remove item">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {visibleFields.map((f) => (
          <div key={f.name} className={f.type === 'textarea' ? 'col-span-full' : ''}>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              {f.label}
            </label>
            {f.type === 'checkbox' ? (
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(item.data[f.name])}
                  onChange={(e) => updateField(f.name, e.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-500"
                />
                Yes
              </label>
            ) : f.type === 'select' ? (
              <select
                value={item.data[f.name] ?? f.options?.[0] ?? ''}
                onChange={(e) => updateField(f.name, e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#111827] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500/60"
              >
                {(f.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            ) : (
              <input
                type={f.type}
                step={f.type === 'number' ? 'any' : undefined}
                value={item.data[f.name] ?? ''}
                onChange={(e) => updateField(f.name, f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#111827] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500/60"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AiQuickLog({ onSaved }) {
  const { bump } = useData()
  const [text, setText] = useState('')
  const [items, setItems] = useState([])
  const [summary, setSummary] = useState('')
  const [warnings, setWarnings] = useState([])
  const [parsing, setParsing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleParse(e) {
    e?.preventDefault()
    if (text.trim().length < 2) {
      setError('Write a short sentence about your day first.')
      return
    }
    setError('')
    setSuccess('')
    setParsing(true)
    try {
      const res = await api.post('/ai/parse-log', { text: text.trim(), date: todayISO() })
      setItems(res.items || [])
      setSummary(res.summary || '')
      setWarnings(res.warnings || [])
      if (!res.items?.length) {
        setError('No log items could be detected. Try mentioning hours, km, ₹ amounts or a doctor visit.')
      }
    } catch (err) {
      setItems([])
      setError(err.message)
    } finally {
      setParsing(false)
    }
  }

  async function handleSaveAll() {
    if (!items.length) return
    setError('')
    setSuccess('')
    setSaving(true)
    try {
      const res = await api.post('/ai/save-parsed', { items })
      if (Array.isArray(res?.saved)) {
        for (const item of res.saved) {
          if (item?.document && item.document.ai_evaluation) {
            notifyAiCoach(item.document.ai_evaluation, { module: item.module })
          }
        }
      }
      setSuccess(`Saved ${res.count} log${res.count === 1 ? '' : 's'} across your trackers!`)
      setItems([])
      setText('')
      setSummary('')
      setWarnings([])
      bump()
      onSaved?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section id="ai-quick-log" className="glass-card relative overflow-hidden p-5 sm:p-6">
      <div className="pointer-events-none absolute -inset-px rounded-2xl bg-gradient-to-r from-emerald-500/20 via-indigo-500/10 to-transparent opacity-70 blur-[2px]" />
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -left-20 bottom-0 h-44 w-44 rounded-full bg-indigo-500/[0.12] blur-3xl" />

      <div className="relative">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400/30 to-indigo-500/30 ring-1 ring-emerald-400/30 shadow-glow-emerald">
              <Wand2 className="h-[18px] w-[18px] text-emerald-300" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">AI Magic Quick-Log</h2>
              <p className="text-[11px] text-slate-400">Describe your day in one sentence — we fill in the trackers</p>
            </div>
          </div>
          <span className="chip border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <Sparkles className="h-3 w-3" /> Powered by OpenRouter
          </span>
        </div>

        <form onSubmit={handleParse} className="relative">
          <div className="shimmer-border rounded-2xl p-[1px]">
            <div className="flex flex-col gap-2 rounded-[15px] bg-[#0B1220] p-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="e.g. 9h duty, 2h Python study, 5km walk, ₹180 food…"
                className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-white placeholder-slate-500 outline-none"
              />
              <button type="submit" disabled={parsing || text.trim().length < 2} className="btn-primary shrink-0 px-4 py-2.5 text-xs sm:text-sm">
                {parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {parsing ? 'Parsing…' : 'Parse with AI'}
              </button>
            </div>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Try:</span>
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => { setText(prompt); setError(''); setSuccess('') }}
              className="max-w-full truncate rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-400 transition hover:border-emerald-500/30 hover:text-emerald-300"
              title={prompt}
            >
              {prompt.length > 42 ? `${prompt.slice(0, 42)}…` : prompt}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" /> {success}
          </div>
        )}

        {items.length > 0 && (
          <div className="mt-5 animate-fade-up">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Preview · {items.length} log{items.length === 1 ? '' : 's'} detected
                </h3>
                {summary && <p className="text-[11px] text-slate-400">{summary}</p>}
              </div>
              <button
                onClick={() => { setItems([]); setSummary(''); setWarnings([]) }}
                className="btn-ghost text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
            </div>

            {warnings.length > 0 && (
              <div className="mb-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
                {warnings.join(' · ')}
              </div>
            )}

            <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <PreviewItem
                  key={`${item.module}-${idx}`}
                  item={item}
                  index={idx}
                  onChange={(i, updated) => setItems((prev) => prev.map((x, j) => (j === i ? updated : x)))}
                  onRemove={(i) => setItems((prev) => prev.filter((_, j) => j !== i))}
                />
              ))}
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button onClick={() => setItems([])} className="btn-secondary text-xs">Discard</button>
              <button onClick={handleSaveAll} disabled={saving} className="btn-primary text-xs sm:text-sm">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {saving ? 'Saving…' : `Save All Logs (${items.length})`}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
