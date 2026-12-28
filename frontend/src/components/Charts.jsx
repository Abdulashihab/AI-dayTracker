import React from 'react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDate, formatINR, formatNumber } from '../lib/format'

const PALETTE = ['#10B981', '#6366F1', '#F59E0B', '#22D3EE', '#F472B6', '#A78BFA', '#FB7185', '#34D399']

function DarkTooltip({ active, payload, label, formatter }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-white/10 bg-[#0B1220]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl">
      {label && <div className="mb-1.5 text-[11px] font-semibold text-slate-400">{label}</div>}
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill }} />
            {entry.name}
          </span>
          <span className="font-semibold text-white">{formatter ? formatter(entry.value, entry.name) : entry.value}</span>
        </div>
      ))}
    </div>
  )
}

function EmptyChart({ message = 'No data yet — log your first entry to see this chart.' }) {
  return (
    <div className="flex h-[250px] items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-white/[0.02] px-6 text-center text-xs text-slate-500">
      {message}
    </div>
  )
}

export function ExpenseDonutChart({ expenses = [], total = 0 }) {
  const data = Object.entries(
    expenses.reduce((acc, e) => {
      const cat = e.category || 'Other'
      acc[cat] = (acc[cat] || 0) + Number(e.amount_inr || 0)
      return acc
    }, {}),
  )
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
    .sort((a, b) => b.value - a.value)

  if (!data.length) return <EmptyChart message="No expenses this month yet. Add a budget entry to see your breakdown." />

  const sum = total || data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[1fr_1fr]">
      <div className="relative h-[230px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={92}
              paddingAngle={3}
              stroke="none"
            >
              {data.map((entry, idx) => (
                <Cell key={entry.name} fill={PALETTE[idx % PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip content={<DarkTooltip formatter={(v) => formatINR(v)} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Spent</span>
          <span className="font-display text-lg font-extrabold text-white">{formatINR(sum, { compact: sum >= 100000 })}</span>
        </div>
      </div>
      <div className="space-y-2">
        {data.slice(0, 6).map((entry, idx) => (
          <div key={entry.name} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex min-w-0 items-center gap-2 text-slate-300">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PALETTE[idx % PALETTE.length] }} />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-semibold text-white">{formatINR(entry.value)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function DutyStudyChart({ trend, showProject = false }) {
  const data = (trend?.dates || []).map((d, i) => ({
    day: formatDate(d, { weekday: 'short' }),
    'Duty Hours': trend.duty_hours?.[i] || 0,
    'Study Hours': trend.study_hours?.[i] || 0,
    'Project Hours': trend.project_hours?.[i] || 0,
  }))
  if (!data.length) return <EmptyChart />

  return (
    <div className="h-[250px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 12, right: 8, left: -22, bottom: 0 }}>
          <defs>
            <linearGradient id="dutyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366F1" stopOpacity={0.45} />
              <stop offset="100%" stopColor="#6366F1" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="studyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#10B981" stopOpacity={0.55} />
            </linearGradient>
            <linearGradient id="projectGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60A5FA" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity={0.5} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 5" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="day" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} unit="h" />
          <Tooltip content={<DarkTooltip formatter={(v) => `${v}h`} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Area type="monotone" dataKey="Duty Hours" stroke="#818CF8" strokeWidth={2.5} fill="url(#dutyGrad)" />
          <Bar dataKey="Study Hours" fill="url(#studyGrad)" radius={[6, 6, 0, 0]} barSize={showProject ? 14 : 18} />
          {showProject && <Bar dataKey="Project Hours" fill="url(#projectGrad)" radius={[6, 6, 0, 0]} barSize={14} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function WeightWalkChart({ data = [] }) {
  if (!data.length) return <EmptyChart message="Log a walk or fitness check-in to see your progress trend." />

  return (
    <div className="h-[250px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 12, right: 4, left: -24, bottom: 0 }}>
          <defs>
            <linearGradient id="walkGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22D3EE" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 5" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis yAxisId="km" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} unit="km" />
          <YAxis yAxisId="kg" orientation="right" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} unit="kg" domain={['dataMin - 2', 'dataMax + 2']} />
          <Tooltip content={<DarkTooltip formatter={(v, name) => (name === 'Walking (km)' ? `${v} km` : `${v} kg`)} />} />
          <Area yAxisId="km" type="monotone" dataKey="Walking (km)" stroke="#22D3EE" strokeWidth={2.5} fill="url(#walkGrad)" connectNulls />
          <Line yAxisId="kg" type="monotone" dataKey="Weight (kg)" stroke="#F472B6" strokeWidth={2.5} dot={{ r: 3, fill: '#F472B6', strokeWidth: 0 }} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ProjectBreakdownChart({ projects = [] }) {
  const totals = Object.entries(
    projects.reduce((acc, p) => {
      const name = p.project_name || 'Untitled project'
      acc[name] = (acc[name] || 0) + Number(p.hours || 0)
      return acc
    }, {}),
  )
    .map(([name, hours]) => ({ name, hours: Math.round(hours * 100) / 100 }))
    .sort((a, b) => b.hours - a.hours)
    .slice(0, 7)

  if (!totals.length) {
    return <EmptyChart message="Log project work to see hours by project." />
  }

  return (
    <div className="h-[250px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={totals} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" stroke="rgba(255,255,255,0.06)" horizontal={false} />
          <XAxis type="number" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} unit="h" />
          <YAxis type="category" dataKey="name" width={130} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<DarkTooltip formatter={(v) => `${v}h`} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Bar dataKey="hours" name="Project Hours" radius={[0, 6, 6, 0]} barSize={20}>
            {totals.map((entry, i) => (
              <Cell key={entry.name} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
