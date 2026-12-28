import React, { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'

export default function OtpAuthCard({ compact = false }) {
  const { login } = useAuth()
  const [step, setStep] = useState('identifier')
  const [identifier, setIdentifier] = useState('')
  const [name, setName] = useState('')
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [delivery, setDelivery] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const otpRefs = useRef([])

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  useEffect(() => {
    if (step === 'otp') otpRefs.current[0]?.focus()
  }, [step])

  const looksLikeEmail = /@/.test(identifier)

  async function handleRequestOtp(e) {
    e?.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await api.post('/auth/request-otp', {
        identifier: identifier.trim(),
        name: name.trim() || undefined,
      }, { auth: false })
      setDelivery(res)
      setIdentifier(res.identifier || identifier.trim())
      setOtp(['', '', '', '', '', ''])
      setStep('otp')
      setCooldown(res.channel === 'console' ? 0 : 60)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleVerify(e) {
    e?.preventDefault()
    const code = otp.join('')
    if (code.length !== 6) {
      setError('Enter all 6 digits of your OTP.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const res = await api.post('/auth/verify-otp', {
        identifier,
        otp: code,
        name: name.trim() || undefined,
      }, { auth: false })
      login(res.access_token, res.user)
    } catch (err) {
      setError(err.message)
      setOtp(['', '', '', '', '', ''])
      otpRefs.current[0]?.focus()
    } finally {
      setBusy(false)
    }
  }

  function handleOtpChange(index, value) {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...otp]
    next[index] = digit
    setOtp(next)
    if (digit && index < 5) otpRefs.current[index + 1]?.focus()
  }

  function handleOtpKeyDown(index, e) {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
    if (e.key === 'Enter') handleVerify()
  }

  function handleOtpPaste(e) {
    e.preventDefault()
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!digits) return
    const next = ['', '', '', '', '', '']
    digits.split('').forEach((d, i) => { next[i] = d })
    setOtp(next)
    otpRefs.current[Math.min(digits.length, 5)]?.focus()
  }

  return (
    <div className={`glass-card relative overflow-hidden ${compact ? 'p-6' : 'p-7 sm:p-8'}`}>
      <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-emerald-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-16 h-44 w-44 rounded-full bg-indigo-500/15 blur-3xl" />

      <div className="relative">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400/25 to-indigo-500/25 ring-1 ring-white/10">
            <Sparkles className="h-5 w-5 text-emerald-300" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              {step === 'identifier' ? 'Welcome aboard' : 'Verify your OTP'}
            </h2>
            <p className="text-xs text-slate-400">
              {step === 'identifier'
                ? 'Instant passwordless login · No app download needed'
                : `Sent to ${identifier}`}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {step === 'identifier' ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label className="label-text">Mobile number or email</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                  {looksLikeEmail ? <Mail className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                </span>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="+91 98765 43210 or you@email.com"
                  autoComplete="tel"
                  className="glass-input pl-10"
                  required
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Indian mobile numbers (+91) and email addresses supported
              </p>
            </div>

            <div>
              <label className="label-text">Your name <span className="normal-case text-slate-500">(optional, for new accounts)</span></label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                  <User className="h-4 w-4" />
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="What should we call you?"
                  maxLength={100}
                  className="glass-input pl-10"
                />
              </div>
            </div>

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {busy ? 'Sending OTP…' : 'Send 6-digit OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-5">
            {delivery?.dev_otp && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                <div className="mb-1 flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-3.5 w-3.5" /> Dev console fallback active
                </div>
                Your OTP is <span className="font-mono text-base font-bold tracking-widest text-amber-100">{delivery.dev_otp}</span>
                <span className="block text-[11px] text-amber-200/70">Configure Telegram / SMTP / Fast2SMS in backend .env for real delivery.</span>
              </div>
            )}

            <div>
              <label className="label-text">Enter 6-digit code</label>
              <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                {otp.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => { otpRefs.current[i] = el }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    onPaste={handleOtpPaste}
                    className="h-12 w-full min-w-0 rounded-xl border border-white/10 bg-[#0B1220] text-center font-mono text-lg font-bold text-white outline-none transition focus:border-emerald-500/70 focus:ring-2 focus:ring-emerald-500/20 sm:h-14 sm:text-xl"
                  />
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => { setStep('identifier'); setError('') }}
                  className="text-slate-400 transition hover:text-slate-200"
                >
                  ← Change identifier
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || busy}
                  onClick={handleRequestOtp}
                  className="inline-flex items-center gap-1.5 font-medium text-emerald-400 transition hover:text-emerald-300 disabled:text-slate-500"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </div>

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {busy ? 'Verifying…' : 'Verify & Enter Dashboard'}
            </button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <Lock className="h-3 w-3" /> Your data is private and isolated to your account
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
