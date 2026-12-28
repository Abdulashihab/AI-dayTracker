import React from 'react'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Plus,
  Stethoscope,
} from 'lucide-react'
import { MODULES } from '../lib/constants'
import { daysUntil, formatDate, relativeDate } from '../lib/format'

export default function AccountabilityBanner({ overview, onQuickAdd, onOpenTracker }) {
  const pending = overview?.pending_logs || []
  const followups = overview?.upcoming_followups || []

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Pending today */}
      <div className="glass-card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-500/10 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/20">
              {pending.length ? <AlertTriangle className="h-[18px] w-[18px]" /> : <CheckCircle2 className="h-[18px] w-[18px]" />}
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                {pending.length ? `Pending today · ${pending.length}` : 'All caught up today!'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {pending.length ? 'Keep your accountability streak alive' : 'Every daily tracker has an entry — brilliant consistency'}
              </p>
            </div>
          </div>
        </div>

        {pending.length > 0 ? (
          <div className="relative mt-4 flex flex-wrap gap-2">
            {pending.map((p) => {
              const spec = MODULES[p.module]
              const Icon = spec?.icon || Plus
              return (
                <button
                  key={p.module}
                  onClick={() => onQuickAdd(p.module)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/20 bg-amber-500/[0.07] px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:border-amber-400/40 hover:bg-amber-500/15"
                >
                  <Icon className="h-3.5 w-3.5 text-amber-400" />
                  {spec?.short || p.label}
                  <Plus className="h-3 w-3 opacity-70" />
                </button>
              )
            })}
          </div>
        ) : (
          <div className="relative mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] px-3.5 py-2.5 text-xs text-emerald-200">
            5/5 daily modules logged · You're building unstoppable momentum.
          </div>
        )}
      </div>

      {/* Doctor reminders */}
      <div className="glass-card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-indigo-500/10 blur-2xl" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/20">
              <CalendarClock className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-white">Doctor Follow-ups</h3>
              <p className="text-[11px] text-slate-400">Next 14 days</p>
            </div>
          </div>
          <button onClick={() => onOpenTracker('doctor_visits')} className="btn-ghost px-2 py-1 text-[11px]">
            All visits <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {followups.length > 0 ? (
          <div className="relative mt-3 space-y-2">
            {followups.slice(0, 2).map((f) => {
              const days = daysUntil(f.next_followup_date)
              return (
                <div key={f.id} className="flex items-center justify-between gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.07] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Stethoscope className="h-4 w-4 shrink-0 text-indigo-400" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">{f.doctor_name}</div>
                      <div className="truncate text-[11px] text-slate-400">
                        {relativeDate(f.next_followup_date)} · {formatDate(f.next_followup_date, { day: 'numeric', month: 'short' })}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-indigo-500/20 px-2.5 py-1 text-[10px] font-bold text-indigo-300">
                    {days === 0 ? 'Today' : `in ${days}d`}
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="relative mt-4 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-400">
            No upcoming follow-ups scheduled. Log a visit with a follow-up date to stay reminded.
          </div>
        )}
      </div>
    </div>
  )
}
