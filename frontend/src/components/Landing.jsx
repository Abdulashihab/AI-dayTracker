import React from 'react'
import {
  ArrowRight,
  BarChart3,
  Brain,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import OtpAuthCard from './OtpAuthCard'
import { BRAND, MODULE_ORDER, MODULES } from '../lib/constants'

const STEPS = [
  {
    icon: Sparkles,
    title: 'Say it naturally',
    text: 'Type one sentence: “9h duty, 2h Python, 5km walk, ₹180 food”.',
    accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    icon: Brain,
    title: 'AI structures it',
    text: 'OpenRouter extracts every metric into the right tracker, ready to review.',
    accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
  },
  {
    icon: BarChart3,
    title: 'Watch your life compound',
    text: 'Streaks, budgets, trends and doctor reminders stay effortlessly up to date.',
    accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
]

export default function Landing() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#090D16]">
      {/* Ambient orbs */}
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-emerald-500/10 blur-[120px] animate-float" />
      <div className="pointer-events-none absolute -right-40 top-20 h-[480px] w-[480px] rounded-full bg-indigo-600/[0.12] blur-[130px] animate-float" style={{ animationDelay: '-3s' }} />
      <div className="pointer-events-none absolute bottom-0 left-1/3 h-[360px] w-[360px] rounded-full bg-amber-500/[0.06] blur-[120px]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />

      {/* Top bar */}
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-6 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-500 shadow-glow-emerald">
            <Sparkles className="h-5 w-5 text-[#04160F]" />
          </div>
          <div>
            <span className="font-display text-lg font-extrabold tracking-tight text-white">{BRAND.name}</span>
            <span className="ml-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">AI Powered</span>
          </div>
        </div>
        <a href="#get-started" className="btn-secondary hidden sm:inline-flex">
          Get Started <ArrowRight className="h-4 w-4" />
        </a>
      </header>

      {/* Hero */}
      <main className="relative z-10 mx-auto max-w-7xl px-5 pb-20 pt-6 sm:px-8 lg:pt-14">
        <div id="get-started" className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
          <div className="animate-fade-up">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Your entire day, in one intelligent workspace
            </div>

            <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.75rem]">
              Live deliberately.
              <br />
              <span className="text-gradient-brand">Track everything.</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              Work duty, study streaks, walking, monthly budget in ₹, fitness and doctor follow-ups —
              <span className="text-slate-200"> log it all with a single sentence.</span> AI DayTracker turns your daily moments into clarity, momentum and accountability.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              {[
                '6 life trackers',
                'AI Magic Quick-Log',
                'Instant OTP login',
                'Private per-user data',
              ].map((item) => (
                <span key={item} className="chip">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {item}
                </span>
              ))}
            </div>

            {/* Live preview quote */}
            <div className="glass-card mt-10 max-w-xl overflow-hidden p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <Zap className="h-3.5 w-3.5" /> ONE SENTENCE → SIX LOGS
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="h-2 w-2 rounded-full bg-indigo-400" />
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                </div>
              </div>
              <p className="rounded-xl border border-white/[0.07] bg-[#0B1220] px-4 py-3 font-mono text-sm text-slate-200">
                “9h duty, 2h Python study, 5km walk, ₹180 food”
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {['9h Duty', '2h Study', '5 km Walk', '₹180 Food'].map((chip, i) => (
                  <div
                    key={chip}
                    className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-2 text-center text-xs font-semibold text-slate-300 animate-fade-up"
                    style={{ animationDelay: `${0.15 * i}s` }}
                  >
                    {chip}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="animate-fade-up" style={{ animationDelay: '0.12s' }}>
            <OtpAuthCard />
            <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Passwordless · 30-day secure session · Data isolated to you
            </p>
          </div>
        </div>

        {/* 6 trackers grid */}
        <section className="mt-24">
          <div className="mb-8 text-center">
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-400">Six Pillars of Your Day</span>
            <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Everything that matters, beautifully unified
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODULE_ORDER.map((key, idx) => {
              const m = MODULES[key]
              const Icon = m.icon
              return (
                <div
                  key={key}
                  className="glass-card glass-card-hover group overflow-hidden p-5 animate-fade-up"
                  style={{ animationDelay: `${idx * 0.06}s` }}
                >
                  <div className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br ${m.gradient} blur-2xl transition-opacity duration-300 group-hover:opacity-100`} />
                  <div className={`relative mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl ${m.bg} ${m.text} ring-1 ring-white/10`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="relative font-display text-base font-bold text-white">{m.label}</h3>
                  <p className="relative mt-1 text-sm text-slate-400">{m.description}</p>
                </div>
              )
            })}
          </div>
        </section>

        {/* How it works */}
        <section className="mt-24">
          <div className="mb-8 text-center">
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-indigo-400">How It Works</span>
            <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">From thought to insight in seconds</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {STEPS.map((s) => {
              const Icon = s.icon
              return (
                <div key={s.title} className="glass-card p-6">
                  <div className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border ${s.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{s.text}</p>
                </div>
              )
            })}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.06] py-7 text-center text-xs text-slate-500">
        <span className="font-display font-semibold text-slate-300">{BRAND.name}</span>
        <span className="mx-2">·</span>
        Built for consistent, intentional days. {BRAND.tagline}
      </footer>
    </div>
  )
}
