import React, { useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  Flame,
  Footprints,
  Loader2,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { api } from '../lib/api'
import { formatDate, formatINR, formatNumber } from '../lib/format'
import { useData } from '../context/DataContext'
import KpiCard from '../components/KpiCard'
import { DutyStudyChart, ExpenseDonutChart, WeightWalkChart } from '../components/Charts'

export default function AnalyticsPage() {
  const { overview, loadingOverview, refreshKey } = useData()
  const [month, setMonth] = useState(overview?.monthly_budget?.month || new Date().toISOString().slice(0, 7))
  const [data, setData] = useState({ budget: [], fitness: [], walk: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      api.get(`/budget_logs?month=${month}&limit=500`),
      api.get('/fitness_logs?limit=100'),
      api.get('/walk_logs?limit=100'),
    ])
      .then(([budget, fitness, walk]) => {
        if (active) setData({ budget: budget || [], fitness: fitness || [], walk: walk || [] })
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [month, refreshKey])

  const expenses = useMemo(
    () => (data.budget || []).filter((b) => b.type === 'expense'),
    [data.budget],
  )
  const expenseTotal = expenses.reduce((s, e) => s + Number(e.amount_inr || 0), 0)

  const progress = useMemo(() => {
    const byDate = {}
    ;(data.walk || []).forEach((w) => {
      if (!w.date) return
      byDate[w.date] = byDate[w.date] || { date: w.date, 'Walking (km)': 0, 'Weight (kg)': null }
      byDate[w.date]['Walking (km)'] += Number(w.distance_km || 0)
    })
    ;(data.fitness || []).forEach((f) => {
      if (!f.date || !f.weight_kg) return
      byDate[f.date] = byDate[f.date] || { date: f.date, 'Walking (km)': 0, 'Weight (kg)': null }
      byDate[f.date]['Weight (kg)'] = Number(f.weight_kg)
    })
    return Object.values(byDate)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((d) => ({ ...d, label: formatDate(d.date, { day: 'numeric', month: 'short' }) }))
  }, [data])

  const trend = overview?.trend_7d
  const weeklyDuty = (trend?.duty_hours || []).reduce((s, v) => s + Number(v || 0), 0)
  const weeklyStudy = (trend?.study_hours || []).reduce((s, v) => s + Number(v || 0), 0)
  const weeklyKm = (trend?.walking_km || []).reduce((s, v) => s + Number(v || 0), 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-white">Analytics & Insights</h1>
          <p className="text-xs text-slate-500">Patterns that turn daily actions into long-term progress</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          Expense month
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="glass-input w-auto py-2 text-xs"
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={BarChart3} label="7-Day Duty" value={formatNumber(weeklyDuty, 1)} unit="hrs" color="#6366F1" accentClass="from-indigo-500/30" />
        <KpiCard icon={TrendingUp} label="7-Day Study" value={formatNumber(weeklyStudy, 1)} unit="hrs" color="#10B981" accentClass="from-emerald-500/30" badge={<span className="flex items-center gap-1"><Flame className="h-3 w-3 text-amber-400" />{overview?.streaks?.study_days || 0}d</span>} />
        <KpiCard icon={Footprints} label="7-Day Walking" value={formatNumber(weeklyKm, 1)} unit="km" color="#22D3EE" accentClass="from-cyan-500/30" badge={`${overview?.streaks?.walking_days || 0}d streak`} />
        <KpiCard icon={Wallet} label="Remaining Budget" value={formatINR(overview?.monthly_budget?.remaining_budget_inr)} color="#F59E0B" accentClass="from-amber-500/30" sub="Income minus expenses" />
      </div>

      {loading && !data.budget.length ? (
        <div className="glass-card flex items-center justify-center gap-2 p-14 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" /> Loading analytics…
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="glass-card p-5">
            <div className="mb-4">
              <h3 className="font-display text-sm font-bold text-white">Expense Breakdown · {month}</h3>
              <p className="text-[11px] text-slate-500">Where your ₹ goes each month</p>
            </div>
            <ExpenseDonutChart expenses={expenses} total={expenseTotal} />
          </div>

          <div className="glass-card p-5">
            <div className="mb-4">
              <h3 className="font-display text-sm font-bold text-white">Duty vs. Study · Last 7 Days</h3>
              <p className="text-[11px] text-slate-500">Balance between work and growth</p>
            </div>
            <DutyStudyChart trend={trend} />
          </div>

          <div className="glass-card p-5 lg:col-span-2">
            <div className="mb-4">
              <h3 className="font-display text-sm font-bold text-white">Weight & Walking Trend · Last 14 Entries</h3>
              <p className="text-[11px] text-slate-500">Health momentum at a glance</p>
            </div>
            <WeightWalkChart data={progress} />
          </div>
        </div>
      )}

      {/* 7-day data table */}
      {trend && (
        <div className="glass-card overflow-hidden p-5">
          <h3 className="mb-4 font-display text-sm font-bold text-white">7-Day Trend Table</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="pb-3 pr-4">Date</th>
                  <th className="pb-3 pr-4">Duty</th>
                  <th className="pb-3 pr-4">Study</th>
                  <th className="pb-3 pr-4">Walk</th>
                  <th className="pb-3 pr-4">Steps</th>
                  <th className="pb-3 pr-4">Expenses</th>
                  <th className="pb-3">Workout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-slate-300">
                {trend.dates.map((d, i) => (
                  <tr key={d} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-4 font-medium text-white">{formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                    <td className="py-2.5 pr-4">{trend.duty_hours?.[i] || 0}h</td>
                    <td className="py-2.5 pr-4">{trend.study_hours?.[i] || 0}h</td>
                    <td className="py-2.5 pr-4">{trend.walking_km?.[i] || 0} km</td>
                    <td className="py-2.5 pr-4">{formatNumber(trend.walking_steps?.[i])}</td>
                    <td className="py-2.5 pr-4">{formatINR(trend.expenses_inr?.[i])}</td>
                    <td className="py-2.5">{trend.workout_mins?.[i] || 0} min</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {loadingOverview && !overview && (
        <p className="text-center text-xs text-slate-500">Refreshing summary…</p>
      )}
    </div>
  )
}
