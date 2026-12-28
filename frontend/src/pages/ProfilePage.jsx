import React from 'react'
import {
  CheckCircle2,
  ChevronRight,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react'
import { MODULE_ORDER, MODULES } from '../lib/constants'
import { formatDate } from '../lib/format'
import { useAuth } from '../context/AuthContext'

export default function ProfilePage({ onOpenTracker }) {
  const { user, logout } = useAuth()
  const isEmail = String(user?.phone_or_email || '').includes('@')

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-white">Profile & Settings</h1>
        <p className="text-xs text-slate-500">Your private, multi-user AI DayTracker workspace</p>
      </div>

      <div className="glass-card relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-5">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/30 to-indigo-500/30 font-display text-2xl font-extrabold text-emerald-200 ring-1 ring-white/15">
            {(user?.name || 'U')[0].toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold text-white">{user?.name || 'My Account'}</h2>
            <div className="mt-1 flex items-center gap-2 text-sm text-slate-400">
              {isEmail ? <Mail className="h-4 w-4 text-emerald-400" /> : <Phone className="h-4 w-4 text-emerald-400" />}
              {user?.phone_or_email}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="chip border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Active 30-day session
              </span>
              <span className="chip">Currency · {user?.currency || 'INR'}</span>
            </div>
          </div>
        </div>

        <div className="relative mt-6 grid gap-3 border-t border-white/[0.07] pt-5 sm:grid-cols-3">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Member Since</div>
            <div className="mt-1 text-sm font-medium text-slate-200">{formatDate(user?.created_at ? String(user.created_at).slice(0, 10) : null)}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Last Login</div>
            <div className="mt-1 text-sm font-medium text-slate-200">{formatDate(user?.last_login ? String(user.last_login).slice(0, 10) : null)}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Account ID</div>
            <div className="mt-1 truncate font-mono text-xs text-slate-400">{user?.id}</div>
          </div>
        </div>
      </div>

      <div className="glass-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <div>
            <h3 className="font-display text-sm font-bold text-white">Privacy & Data Isolation</h3>
            <p className="text-[11px] text-slate-500">Every log you create is strictly scoped to your account</p>
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#0B1220] p-4 text-xs leading-relaxed text-slate-400">
          Authentication uses passwordless 6-digit OTPs with a 5-minute expiry and a 30-day signed JWT.
          All API requests include your Bearer token, and all MongoDB queries filter by your unique <code className="text-emerald-300">user_id</code>.
          No other user can read, edit or delete your entries.
        </div>
      </div>

      <div className="glass-card p-5 sm:p-6">
        <h3 className="mb-3 font-display text-sm font-bold text-white">Your Trackers</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {MODULE_ORDER.map((key) => {
            const m = MODULES[key]
            const Icon = m.icon
            return (
              <button
                key={key}
                onClick={() => onOpenTracker(`tracker:${key}`)}
                className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-2.5 text-left transition hover:border-white/15 hover:bg-white/[0.06]"
              >
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${m.bg} ${m.text}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="flex-1 text-xs font-semibold text-slate-200">{m.label}</span>
                <ChevronRight className="h-4 w-4 text-slate-600" />
              </button>
            )
          })}
        </div>
      </div>

      <div className="glass-card flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-emerald-400" />
          <div>
            <div className="text-sm font-semibold text-white">Ready for a fresh start?</div>
            <div className="text-[11px] text-slate-500">Sign out of this device. Your data stays safe.</div>
          </div>
        </div>
        <button onClick={logout} className="btn-secondary border-rose-500/25 text-rose-300 hover:border-rose-500/50 hover:bg-rose-500/10">
          <LogOut className="h-4 w-4" /> Logout
        </button>
      </div>

      <p className="flex items-center justify-center gap-1.5 pt-2 text-center text-[11px] text-slate-600">
        <User className="h-3 w-3" /> AI DayTracker · Built for intentional days
      </p>
    </div>
  )
}
