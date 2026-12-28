import React from 'react'
import { ArrowUpRight } from 'lucide-react'

export default function KpiCard({
  icon: Icon,
  label,
  value,
  unit,
  sub,
  badge,
  color = '#10B981',
  accentClass = 'from-emerald-500/20',
  progress,
  onClick,
  children,
}) {
  const interactive = Boolean(onClick)
  const Wrapper = interactive ? 'button' : 'div'
  return (
    <Wrapper
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={`glass-card group relative overflow-hidden p-5 text-left ${
        interactive ? 'glass-card-hover cursor-pointer' : ''
      }`}
    >
      <div className={`pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-gradient-to-br ${accentClass} to-transparent blur-2xl transition-opacity duration-300`} />
      <div className="relative flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-white/10"
            style={{ backgroundColor: `${color}1F`, color }}
          >
            <Icon className="h-5 w-5" />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
        </div>
        {badge && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-slate-300">
            {badge}
          </span>
        )}
      </div>

      <div className="relative mt-4 flex items-baseline gap-1.5">
        <span className="font-display text-[26px] font-extrabold leading-none tracking-tight text-white sm:text-[28px]">
          {value}
        </span>
        {unit && <span className="text-xs font-medium text-slate-400">{unit}</span>}
        {interactive && <ArrowUpRight className="ml-auto h-4 w-4 text-slate-600 transition group-hover:text-slate-300" />}
      </div>

      {progress !== undefined && (
        <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%`, backgroundColor: color }}
          />
        </div>
      )}

      {sub && <p className="relative mt-2.5 text-[11px] text-slate-400">{sub}</p>}
      {children}
    </Wrapper>
  )
}
