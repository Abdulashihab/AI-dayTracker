import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CalendarDays,
  Flame,
  FolderGit2,
  Footprints,
  HeartPulse,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Stethoscope,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { api } from '../lib/api'
import { MODULE_ORDER, MODULES } from '../lib/constants'
import {
  cleanDietScore,
  daysUntil,
  firstName,
  formatDate,
  formatHours,
  formatINR,
  formatNumber,
  greeting,
  monthISO,
  relativeDate,
  shiftDays,
  todayISO,
} from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import AiQuickLog from '../components/AiQuickLog'
import AccountabilityBanner from '../components/AccountabilityBanner'
import KpiCard from '../components/KpiCard'
import { DutyStudyChart, ExpenseDonutChart, WeightWalkChart } from '../components/Charts'

const RATING_STYLES = {
  good: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  alert: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
}

export default function Dashboard({ onQuickAdd, onOpenTracker }) {
  const { user } = useAuth()
  const { overview, loadingOverview, overviewError, refreshKey, refreshOverview } = useData()
  const [aux, setAux] = useState({ budget: [], fitness: [], walk: [], projects: [] })
  const [review, setReview] = useState({ loading: false, error: '', data: null })

  useEffect(() => {
    let active = true
    const month = monthISO()
    Promise.all([
      api.get(`/budget_logs?month=${month}&limit=500`),
      api.get('/fitness_logs?limit=100'),
      api.get('/walk_logs?limit=100'),
      api.get('/project_logs?limit=500'),
    ])
      .then(([budget, fitness, walk, projects]) => {
        if (active) setAux({
          budget: budget || [],
          fitness: fitness || [],
          walk: walk || [],
          projects: projects || [],
        })
      })
      .catch(() => {})
    return () => { active = false }
  }, [refreshKey])

  const derived = useMemo(() => {
    const trend = overview?.trend_7d
    const weeklyDuty = (trend?.duty_hours || []).reduce((s, v) => s + Number(v || 0), 0)
    const weeklyStudy = (trend?.study_hours || []).reduce((s, v) => s + Number(v || 0), 0)
    const weeklyKm = (trend?.walking_km || []).reduce((s, v) => s + Number(v || 0), 0)
    const expenses = (aux.budget || []).filter((b) => b.type === 'expense')
    const expenseTotal = expenses.reduce((s, b) => s + Number(b.amount_inr || 0), 0)

    const today = todayISO()
    const recentFitness = (aux.fitness || [])
      .filter((f) => f.date >= shiftDays(today, -7))
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    const latestWeight = [...(aux.fitness || [])]
      .filter((f) => f.weight_kg)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
      .slice(-1)[0]
    const dietScore = cleanDietScore(recentFitness)

    // Merge walking km and weight kg by date for the progress chart.
    const byDate = {}
    ;(aux.walk || []).forEach((w) => {
      if (!w.date) return
      byDate[w.date] = byDate[w.date] || { date: w.date, 'Walking (km)': 0, 'Weight (kg)': null }
      byDate[w.date]['Walking (km)'] += Number(w.distance_km || 0)
    })
    ;(aux.fitness || []).forEach((f) => {
      if (!f.date || !f.weight_kg) return
      byDate[f.date] = byDate[f.date] || { date: f.date, 'Walking (km)': 0, 'Weight (kg)': null }
      byDate[f.date]['Weight (kg)'] = Number(f.weight_kg)
    })
    const progress = Object.values(byDate)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-10)
      .map((d) => ({ ...d, label: formatDate(d.date, { day: 'numeric', month: 'short' }) }))

    const nextFollowup = (overview?.upcoming_followups || [])[0] || null
    const weeklyProject = overview?.weekly_project_hours ?? (trend?.project_hours || []).reduce((s, v) => s + Number(v || 0), 0)
    const activeProjects = new Set((aux.projects || []).filter((p) => p.status === 'in_progress').map((p) => p.project_name)).size
    return {
      weeklyDuty, weeklyStudy, weeklyKm, expenses, expenseTotal,
      latestWeight, dietScore, progress, nextFollowup, weeklyProject, activeProjects,
    }
  }, [overview, aux])

  const todayTotals = overview?.today_totals || {}
  const budget = overview?.monthly_budget || {}
  const streaks = overview?.streaks || {}
  const budgetUsed = budget.income_inr > 0
    ? Math.round((Number(budget.expenses_inr || 0) / Number(budget.income_inr)) * 100)
    : 0

  async function runDailyReview() {
    setReview({ loading: true, error: '', data: null })
    try {
      const res = await api.post('/ai/daily-review')
      setReview({ loading: false, error: '', data: res })
    } catch (err) {
      setReview({ loading: false, error: err.message, data: null })
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Mobile greeting */}
      <div className="flex items-end justify-between gap-3 lg:hidden">
        <div>
          <p className="text-xs text-slate-500">{formatDate(todayISO(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold text-white">
            {greeting()}, <span className="text-gradient-brand">{firstName(user?.name)}</span>
          </h1>
        </div>
        <button onClick={refreshOverview} className="btn-ghost p-2" title="Refresh">
          <RefreshCw className={`h-4 w-4 ${loadingOverview ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {overviewError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4" /> {overviewError}</span>
          <button onClick={refreshOverview} className="font-semibold underline">Retry</button>
        </div>
      )}

      <AiQuickLog onSaved={refreshOverview} />

      {/* AI Coach Insights */}
      <section className="glass-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-white">AI Coach Insights</h3>
            <p className="text-[11px] text-slate-500">Full day AI review across all trackers</p>
          </div>
          <button onClick={runDailyReview} disabled={review.loading} className="btn-primary">
            {review.loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {review.loading ? 'Reviewing…' : 'Run Full Day AI Review'}
          </button>
        </div>

        {review.loading && (
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" /> Generating AI review…
          </div>
        )}
        {review.error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4" /> {review.error}
          </div>
        )}
        {!review.loading && !review.error && !review.data && (
          <p className="text-[11px] text-slate-500">Log something today to generate coaching feedback.</p>
        )}
        {review.data && (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-slate-300">{review.data.summary}</p>
            {Array.isArray(review.data.entries) && review.data.entries.length > 0 ? (
              review.data.entries.map((entry, i) => {
                const m = MODULES[entry.module]
                const moduleLabel = m ? m.label : entry.module
                const rating = entry.rating || 'warning'
                const style = RATING_STYLES[rating] || RATING_STYLES.warning
                const isLatest = i === review.data.entries.length - 1
                return (
                  <div
                    key={`${entry.module}-${i}`}
                    className={`rounded-xl border p-3.5 ${isLatest ? 'border-emerald-500/40 bg-white/[0.04]' : 'border-white/[0.07] bg-white/[0.02]'}`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-white">{moduleLabel}</span>
                      {entry.entry_summary && <span className="text-[11px] text-slate-400">{entry.entry_summary}</span>}
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${style}`}>{rating}</span>
                      {isLatest && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">Latest</span>}
                    </div>
                    {entry.feedback && <p className="mt-1.5 text-[11px] text-slate-300">{entry.feedback}</p>}
                    {entry.action_tip && <p className="mt-1 text-[10px] text-slate-500">{entry.action_tip}</p>}
                  </div>
                )
              })
            ) : (
              <p className="text-[11px] text-slate-500">No coaching entries for today.</p>
            )}
          </div>
        )}
      </section>

      {overview ? (
        <>
          <AccountabilityBanner
            overview={overview}
            onQuickAdd={onQuickAdd}
            onOpenTracker={onOpenTracker}
          />

          {/* 6 KPI Bento Cards */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-400">Your Day at a Glance</h2>
              <span className="text-[11px] text-slate-500">{formatDate(overview.date)}</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <KpiCard
                icon={Briefcase}
                label="Weekly Duty Hours"
                value={formatNumber(derived.weeklyDuty, 1)}
                unit="hrs"
                badge={`${formatHours(todayTotals.duty_hours)} today`}
                color="#6366F1"
                accentClass="from-indigo-500/30"
                sub={Number(todayTotals.overtime_hours) > 0 ? `+${formatHours(todayTotals.overtime_hours)} overtime today` : '7-day rolling duty total'}
                onClick={() => onOpenTracker('work_logs')}
              />
              <KpiCard
                icon={BookOpen}
                label="Study Hours & Streak"
                value={formatNumber(derived.weeklyStudy, 1)}
                unit="hrs / week"
                badge={<span className="flex items-center gap-1"><Flame className="h-3 w-3 text-amber-400" />{streaks.study_days}d streak</span>}
                color="#10B981"
                accentClass="from-emerald-500/30"
                sub={`${formatHours(todayTotals.study_hours)} studied today`}
                onClick={() => onOpenTracker('study_logs')}
              />
              <KpiCard
                icon={Footprints}
                label="Walking Distance & Steps"
                value={formatNumber(todayTotals.walking_km, 1)}
                unit="km today"
                badge={`${streaks.walking_days}d streak`}
                color="#22D3EE"
                accentClass="from-cyan-500/30"
                sub={`${formatNumber(todayTotals.walking_steps)} steps · ${formatNumber(derived.weeklyKm, 1)} km this week`}
                onClick={() => onOpenTracker('walk_logs')}
              />
              <KpiCard
                icon={Wallet}
                label="Remaining Monthly Budget"
                value={formatINR(budget.remaining_budget_inr)}
                badge={budget.month}
                color={Number(budget.remaining_budget_inr) < 0 ? '#FB7185' : '#F59E0B'}
                accentClass={Number(budget.remaining_budget_inr) < 0 ? 'from-rose-500/30' : 'from-amber-500/30'}
                progress={budgetUsed}
                sub={`${formatINR(budget.income_inr)} income · ${formatINR(budget.expenses_inr)} spent`}
                onClick={() => onOpenTracker('budget_logs')}
              />
              <KpiCard
                icon={HeartPulse}
                label="Weight & Clean Diet"
                value={derived.latestWeight?.weight_kg ? `${derived.latestWeight.weight_kg}` : '—'}
                unit={derived.latestWeight?.weight_kg ? 'kg' : ''}
                badge={`${derived.dietScore}% clean diet`}
                color="#F472B6"
                accentClass="from-pink-500/30"
                progress={derived.dietScore}
                sub={derived.latestWeight ? `Last logged ${relativeDate(derived.latestWeight.date)}` : 'Log your weight & meals'}
                onClick={() => onOpenTracker('fitness_logs')}
              />
              <KpiCard
                icon={Stethoscope}
                label="Next Doctor Visit"
                value={derived.nextFollowup ? relativeDate(derived.nextFollowup.next_followup_date) : 'None'}
                unit=""
                badge={derived.nextFollowup ? (daysUntil(derived.nextFollowup.next_followup_date) === 0 ? 'Today' : `in ${daysUntil(derived.nextFollowup.next_followup_date)}d`) : '14d window'}
                color="#A78BFA"
                accentClass="from-violet-500/30"
                sub={derived.nextFollowup ? `${derived.nextFollowup.doctor_name} · ${derived.nextFollowup.hospital_clinic || 'Follow-up'}` : 'No follow-ups coming up'}
                onClick={() => onOpenTracker('doctor_visits')}
              />
              <KpiCard
                icon={FolderGit2}
                label="Project Works"
                value={formatNumber(derived.weeklyProject, 1)}
                unit="hrs / week"
                badge={`${formatHours(todayTotals.project_hours)} today`}
                color="#60A5FA"
                accentClass="from-blue-500/30"
                sub={`${derived.activeProjects} active project${derived.activeProjects === 1 ? '' : 's'} · Build & ship consistently`}
                onClick={() => onOpenTracker('project_logs')}
              />
            </div>
          </section>

          {/* Charts */}
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="glass-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">Monthly Expense Breakdown</h3>
                  <p className="text-[11px] text-slate-500">{budget.month} · {formatINR(derived.expenseTotal)} total</p>
                </div>
                <button onClick={() => onOpenTracker('budget_logs')} className="btn-ghost p-1.5">
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
              <ExpenseDonutChart expenses={derived.expenses} total={derived.expenseTotal} />
            </div>

            <div className="glass-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">Duty vs. Study vs. Project Hours</h3>
                  <p className="text-[11px] text-slate-500">Last 7 days · Area = duty, Green = study, Blue = projects</p>
                </div>
                <TrendingUp className="h-4 w-4 text-indigo-400" />
              </div>
              <DutyStudyChart trend={overview.trend_7d} showProject />
            </div>

            <div className="glass-card p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">Weight & Walking Progress</h3>
                  <p className="text-[11px] text-slate-500">Walking km (cyan area) vs. weight kg (pink line)</p>
                </div>
                <Target className="h-4 w-4 text-cyan-400" />
              </div>
              <WeightWalkChart data={derived.progress} />
            </div>
          </section>

          {/* Quick tracker tiles */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-400">Quick Access Trackers</h2>
              <span className="text-[11px] text-slate-500">Tap to view or add entries</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
              {MODULE_ORDER.map((key) => {
                const m = MODULES[key]
                const Icon = m.icon
                return (
                  <div key={key} className="glass-card glass-card-hover group p-4">
                    <button onClick={() => onOpenTracker(key)} className="block w-full text-left">
                      <div className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl ${m.bg} ${m.text}`}>
                        <Icon className="h-[18px] w-[18px]" />
                      </div>
                      <div className="text-xs font-bold text-white">{m.short}</div>
                      <div className="mt-0.5 truncate text-[10px] text-slate-500">{m.description}</div>
                    </button>
                    <button
                      onClick={() => onQuickAdd(key)}
                      className="mt-3 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 transition group-hover:text-emerald-300"
                    >
                      <Plus className="h-3 w-3" /> Add entry
                    </button>
                  </div>
                )
              })}
            </div>
          </section>
        </>
      ) : (
        <div className="glass-card flex items-center justify-center gap-3 p-14 text-sm text-slate-400">
          {loadingOverview ? <><RefreshCw className="h-5 w-5 animate-spin text-emerald-400" /> Loading your dashboard…</> : 'No dashboard data available.'}
        </div>
      )}
    </div>
  )
}
