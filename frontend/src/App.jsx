import React, { useCallback, useEffect, useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider } from './context/DataContext'
import { MODULE_ORDER, MODULES } from './lib/constants'
import Landing from './components/Landing'
import Layout from './components/Layout'
import TrackerModal from './components/TrackerModal'
import ToastHost from './components/AiCoachToast'
import Dashboard from './pages/Dashboard'
import TrackerPage from './pages/TrackerPage'
import AnalyticsPage from './pages/AnalyticsPage'
import ProfilePage from './pages/ProfilePage'

function parsePath(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/') return 'dashboard'
  if (clean === '/analytics') return 'analytics'
  if (clean === '/profile') return 'profile'
  if (clean.startsWith('/tracker/')) {
    const key = clean.slice('/tracker/'.length)
    if (MODULES[key]) return `tracker:${key}`
  }
  return 'dashboard'
}

function routeToPath(route) {
  if (route === 'dashboard') return '/'
  if (route === 'analytics') return '/analytics'
  if (route === 'profile') return '/profile'
  if (route.startsWith('tracker:')) return `/tracker/${route.slice('tracker:'.length)}`
  return '/'
}

function QuickAddPicker({ onSelect, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-t-3xl border border-white/10 bg-[#111827] p-5 animate-fade-up sm:rounded-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-white">What would you like to log?</h3>
            <p className="text-[11px] text-slate-500">Pick a tracker to add an entry</p>
          </div>
          <button onClick={onClose} className="btn-ghost p-2"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {MODULE_ORDER.map((key) => {
            const m = MODULES[key]
            const Icon = m.icon
            return (
              <button
                key={key}
                onClick={() => onSelect(key)}
                className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-left transition hover:border-emerald-500/30 hover:bg-white/[0.06]"
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${m.bg} ${m.text}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-white">{m.short}</span>
                  <span className="block truncate text-[10px] text-slate-500">{m.description}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function AppShell() {
  const { token, loading } = useAuth()
  const [route, setRoute] = useState(() => parsePath(window.location.pathname))
  const [modal, setModal] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)

  useEffect(() => {
    const onPop = () => setRoute(parsePath(window.location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (!token) {
      setModal(null)
      setPickerOpen(false)
    }
  }, [token])

  const navigate = useCallback((nextRoute) => {
    // Accept both bare module keys ("work_logs") and prefixed routes ("tracker:work_logs").
    const normalized = MODULES[nextRoute] ? `tracker:${nextRoute}` : nextRoute
    setRoute(normalized)
    const path = routeToPath(normalized)
    if (window.location.pathname !== path) window.history.pushState({}, '', path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const openQuickAdd = useCallback((moduleKey = null, entry = null) => {
    if (moduleKey) setModal({ moduleKey, entry })
    else setPickerOpen(true)
  }, [])

  const focusAI = useCallback(() => {
    navigate('dashboard')
    setTimeout(() => {
      const el = document.getElementById('ai-quick-log')
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.querySelector('input[type="text"]')?.focus({ preventScroll: true })
    }, 120)
  }, [navigate])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090D16]">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
          <span className="text-xs font-medium tracking-wide">Loading AI DayTracker…</span>
        </div>
      </div>
    )
  }

  if (!token) return <Landing />

  return (
    <>
      <Layout route={route} onNavigate={navigate} onQuickAdd={openQuickAdd} onFocusAI={focusAI}>
        {route === 'dashboard' && (
          <Dashboard onQuickAdd={openQuickAdd} onOpenTracker={navigate} />
        )}
        {route.startsWith('tracker:') && (
          <TrackerPage moduleKey={route.slice('tracker:'.length)} onQuickAdd={openQuickAdd} />
        )}
        {route === 'analytics' && <AnalyticsPage />}
        {route === 'profile' && <ProfilePage onOpenTracker={navigate} />}
      </Layout>

      {pickerOpen && (
        <QuickAddPicker
          onSelect={(key) => { setPickerOpen(false); setModal({ moduleKey: key, entry: null }) }}
          onClose={() => setPickerOpen(false)}
        />
      )}
      {modal && (
        <TrackerModal
          moduleKey={modal.moduleKey}
          entry={modal.entry}
          onClose={() => setModal(null)}
        />
      )}
      <ToastHost />
    </>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <AppShell />
      </DataProvider>
    </AuthProvider>
  )
}
