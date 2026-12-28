import React, { useState } from 'react'
import {
  BarChart3,
  Flame,
  Footprints,
  Home,
  LayoutDashboard,
  LogOut,
  Plus,
  Sparkles,
  User,
  X,
} from 'lucide-react'
import { MODULE_ORDER, MODULES } from '../lib/constants'
import { formatDate, firstName, greeting, todayISO } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'

export default function Layout({ route, onNavigate, onQuickAdd, onFocusAI, children }) {
  const { user, logout } = useAuth()
  const { overview } = useData()
  const [drawerOpen, setDrawerOpen] = useState(false)

  const studyStreak = overview?.streaks?.study_days || 0
  const walkStreak = overview?.streaks?.walking_days || 0
  const displayName = firstName(user?.name, 'there')

  const openTrackerDrawer = () => setDrawerOpen(true)
  const go = (id) => {
    setDrawerOpen(false)
    onNavigate(id)
  }

  const SidebarButton = ({ item }) => {
    const Icon = item.icon
    const active = route === item.id
    return (
      <button
        onClick={() => go(item.id)}
        className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
          active
            ? 'bg-gradient-to-r from-emerald-500/20 to-emerald-500/5 text-emerald-300 ring-1 ring-emerald-500/25'
            : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
        }`}
      >
        {active && <span className="absolute left-0 h-6 w-1 rounded-r-full bg-emerald-400 shadow-glow-emerald" />}
        <Icon className={`h-[18px] w-[18px] ${active ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300'}`} />
        <span className="flex-1 text-left">{item.label}</span>
        {active && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
      </button>
    )
  }

  return (
    <div className="min-h-screen bg-[#090D16]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-white/[0.06] bg-[#0B111E]/95 backdrop-blur-xl lg:flex">
        <div className="flex items-center gap-3 px-5 pb-5 pt-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-500 shadow-glow-emerald">
            <Sparkles className="h-5 w-5 text-[#04160F]" />
          </div>
          <div>
            <div className="font-display text-[15px] font-extrabold tracking-tight text-white">AI DayTracker</div>
            <div className="text-[10px] font-medium uppercase tracking-widest text-emerald-400/80">Life OS</div>
          </div>
        </div>

        <div className="px-4">
          <button
            onClick={() => onQuickAdd()}
            className="btn-primary w-full justify-center py-2.5 text-[13px]"
          >
            <Plus className="h-4 w-4" /> Quick Add Log
          </button>
        </div>

        <nav className="mt-6 flex-1 space-y-6 overflow-y-auto px-3 pb-4 no-scrollbar">
          <div>
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-600">Overview</p>
            <div className="relative space-y-1">
              <SidebarButton item={{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }} />
              <SidebarButton item={{ id: 'analytics', label: 'Analytics', icon: BarChart3 }} />
            </div>
          </div>
          <div>
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-600">6 Trackers</p>
            <div className="relative space-y-1">
              {MODULE_ORDER.map((key) => (
                <SidebarButton
                  key={key}
                  item={{ id: `tracker:${key}`, label: MODULES[key].label, icon: MODULES[key].icon }}
                />
              ))}
            </div>
          </div>
        </nav>

        <div className="border-t border-white/[0.06] p-4">
          <div className="mb-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.07] px-3 py-2">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300/80">
                <Flame className="h-3 w-3" /> Study
              </div>
              <div className="mt-0.5 font-display text-lg font-bold text-white">{studyStreak}<span className="ml-1 text-[10px] font-medium text-slate-400">days</span></div>
            </div>
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.07] px-3 py-2">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-cyan-300/80">
                <Footprints className="h-3 w-3" /> Walk
              </div>
              <div className="mt-0.5 font-display text-lg font-bold text-white">{walkStreak}<span className="ml-1 text-[10px] font-medium text-slate-400">days</span></div>
            </div>
          </div>
          <button
            onClick={() => go('profile')}
            className="flex w-full items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-left transition hover:border-white/15 hover:bg-white/[0.06]"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400/30 to-indigo-500/30 text-sm font-bold text-emerald-200">
              {displayName[0]?.toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">{user?.name || 'My Account'}</div>
              <div className="truncate text-[11px] text-slate-500">{user?.phone_or_email}</div>
            </div>
            <LogOut onClick={(e) => { e.stopPropagation(); logout() }} className="h-4 w-4 text-slate-500 transition hover:text-rose-400" title="Logout" />
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="lg:pl-[248px]">
        {/* Top header */}
        <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#090D16]/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 lg:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-500">
                <Sparkles className="h-4 w-4 text-[#04160F]" />
              </div>
              <div>
                <div className="font-display text-sm font-extrabold text-white">AI DayTracker</div>
                <div className="text-[10px] text-slate-500">{formatDate(todayISO(), { weekday: 'short', day: 'numeric', month: 'short' })}</div>
              </div>
            </div>

            <div className="hidden lg:block">
              <h1 className="font-display text-xl font-bold text-white">
                {greeting()}, <span className="text-gradient-brand">{displayName}</span>
              </h1>
              <p className="text-xs text-slate-500">
                {formatDate(todayISO(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · Make today count
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-1.5 sm:flex">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300" title="Study streak">
                  <Flame className="h-3.5 w-3.5 text-amber-400" /> {studyStreak}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300" title="Walking streak">
                  <Footprints className="h-3.5 w-3.5 text-cyan-400" /> {walkStreak}
                </span>
              </div>
              <button
                onClick={() => onQuickAdd()}
                className="btn-secondary hidden px-3 py-2 sm:inline-flex"
                title="Quick add log"
              >
                <Plus className="h-4 w-4" /> <span className="hidden md:inline">Add Log</span>
              </button>
              <button
                onClick={() => go('profile')}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:text-white lg:hidden"
                title="Profile"
              >
                <User className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-7">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#0B111E]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around">
          <button
            onClick={() => go('dashboard')}
            className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${route === 'dashboard' ? 'text-emerald-400' : 'text-slate-500'}`}
          >
            <Home className="h-5 w-5" /> Home
          </button>
          <button
            onClick={openTrackerDrawer}
            className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${route.startsWith('tracker:') || drawerOpen ? 'text-emerald-400' : 'text-slate-500'}`}
          >
            <LayoutDashboard className="h-5 w-5" /> Trackers
          </button>
          <button
            onClick={onFocusAI}
            className="-mt-5 flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-[#04160F] shadow-lg shadow-emerald-500/30 active:scale-95"
            aria-label="AI Quick Log"
          >
            <Sparkles className="h-5 w-5" />
          </button>
          <button
            onClick={() => go('analytics')}
            className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${route === 'analytics' ? 'text-emerald-400' : 'text-slate-500'}`}
          >
            <BarChart3 className="h-5 w-5" /> Stats
          </button>
          <button
            onClick={() => go('profile')}
            className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${route === 'profile' ? 'text-emerald-400' : 'text-slate-500'}`}
          >
            <User className="h-5 w-5" /> Profile
          </button>
        </div>
      </nav>

      {/* Mobile trackers sheet */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl border-t border-white/10 bg-[#111827] p-5 pb-8 animate-fade-up">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Your 6 Trackers</h3>
                <p className="text-xs text-slate-500">Choose a tracker or add an entry directly</p>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="btn-ghost p-2">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5">
              {MODULE_ORDER.map((key) => {
                const m = MODULES[key]
                const Icon = m.icon
                return (
                  <div key={key} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                    <button onClick={() => go(`tracker:${key}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${m.bg} ${m.text}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">{m.label}</div>
                        <div className="truncate text-[11px] text-slate-500">{m.description}</div>
                      </div>
                    </button>
                    <button
                      onClick={() => { setDrawerOpen(false); onQuickAdd(key) }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400"
                      aria-label={`Add ${m.label}`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
