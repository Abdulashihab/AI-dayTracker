import React, { useEffect, useState } from 'react'
import { AlertCircle, Loader2, Save, X } from 'lucide-react'
import { api } from '../lib/api'
import { notifyAiCoach } from '../lib/aiCoachEvents'
import { MODULES } from '../lib/constants'
import { todayISO } from '../lib/format'
import { useData } from '../context/DataContext'

function defaultValues(moduleKey, entry) {
  const spec = MODULES[moduleKey]
  const values = {}
  spec.fields.forEach((f) => {
    if (entry && entry[f.name] !== undefined && entry[f.name] !== null) {
      values[f.name] = entry[f.name]
    } else if (f.type === 'date') {
      values[f.name] = todayISO()
    } else if (f.type === 'checkbox') {
      values[f.name] = false
    } else if (f.type === 'select') {
      values[f.name] = f.name === 'type' ? 'expense' : (f.options?.[0] || '')
    } else {
      values[f.name] = ''
    }
  })
  return values
}

export default function TrackerModal({ moduleKey, entry = null, onClose, onSaved }) {
  const spec = MODULES[moduleKey]
  const Icon = spec.icon
  const { bump } = useData()
  const [values, setValues] = useState(() => defaultValues(moduleKey, entry))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  function setField(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const payload = {}
    for (const f of spec.fields) {
      const raw = values[f.name]
      if (f.type === 'checkbox') {
        payload[f.name] = Boolean(raw)
      } else if (f.type === 'number') {
        if (raw !== '' && raw !== null && raw !== undefined) payload[f.name] = Number(raw)
      } else if (raw !== '' && raw !== null && raw !== undefined) {
        payload[f.name] = raw
      }
    }
    if (spec.dateField && !payload[spec.dateField]) {
      setError(`Please choose a ${spec.dateField === 'visit_date' ? 'visit date' : 'date'}.`)
      return
    }

    setBusy(true)
    try {
      let res
      if (entry?.id) res = await api.put(`/${moduleKey}/${entry.id}`, payload)
      else res = await api.post(`/${moduleKey}`, payload)
      if (res && res.ai_evaluation) notifyAiCoach(res.ai_evaluation, { module: moduleKey })
      bump()
      onSaved?.()
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#111827] shadow-2xl animate-fade-up sm:rounded-2xl">
        <div className={`h-1 w-full bg-gradient-to-r ${spec.gradient}`} />
        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${spec.bg} ${spec.text}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-white">
                {entry ? `Edit ${spec.label}` : `Add ${spec.label}`}
              </h3>
              <p className="text-[11px] text-slate-500">{spec.description}</p>
            </div>
          </div>
          <button onClick={() => !busy && onClose()} className="btn-ghost p-2">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {spec.fields.map((f) => {
              const wide = f.type === 'textarea' || (f.name === 'notes' || f.name === 'meals_summary' || f.name === 'prescription_notes')
              const selectOptions = f.type === 'select'
                ? ((f.options || []).includes(values[f.name])
                  ? (f.options || [])
                  : [...(f.options || []), values[f.name]]).filter(Boolean)
                : []
              return (
                <div key={f.name} className={wide ? 'sm:col-span-2' : ''}>
                  {f.type === 'checkbox' ? (
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                      <input
                        type="checkbox"
                        checked={Boolean(values[f.name])}
                        onChange={(e) => setField(f.name, e.target.checked)}
                        className="h-4 w-4 rounded border-white/20 bg-[#0B1220] accent-emerald-500"
                      />
                      <span className="text-sm font-medium text-slate-200">{f.label}</span>
                    </label>
                  ) : (
                    <>
                      <label className="label-text">
                        {f.label} {f.required && <span className="text-rose-400">*</span>}
                      </label>
                      {f.type === 'select' ? (
                        <select
                          value={values[f.name] ?? ''}
                          onChange={(e) => setField(f.name, e.target.value)}
                          required={f.required}
                          className="glass-input capitalize"
                        >
                          {selectOptions.map((opt) => (
                            <option key={opt} value={opt} className="bg-[#111827]">{opt}</option>
                          ))}
                        </select>
                      ) : f.type === 'textarea' ? (
                        <textarea
                          rows={3}
                          value={values[f.name] ?? ''}
                          onChange={(e) => setField(f.name, e.target.value)}
                          placeholder={f.placeholder}
                          className="glass-input resize-none"
                        />
                      ) : (
                        <input
                          type={f.type}
                          step={f.type === 'number' ? 'any' : undefined}
                          min={f.min}
                          max={f.max}
                          value={values[f.name] ?? ''}
                          onChange={(e) => setField(f.name, e.target.value)}
                          placeholder={f.placeholder}
                          required={f.required}
                          className="glass-input"
                        />
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} disabled={busy} className="btn-secondary flex-1">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary flex-1">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {entry ? 'Save Changes' : `Save ${spec.short}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
