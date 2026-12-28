import React, { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { AI_COACH_EVENT } from '../lib/aiCoachEvents'

const RATING_STYLES = {
  good: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  alert: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
}

const RATING_LABELS = {
  good: 'Good',
  warning: 'Warning',
  alert: 'Alert',
}

function ratingStyle(rating) {
  return RATING_STYLES[rating] || 'border-white/10 bg-white/[0.05] text-slate-300'
}

function ratingLabel(rating) {
  if (!rating) return 'AI Coach'
  return RATING_LABELS[rating] || String(rating).charAt(0).toUpperCase() + String(rating).slice(1)
}

let toastId = 0

export default function ToastHost() {
  const [toasts, setToasts] = useState([])
  const timers = useRef({})

  useEffect(() => {
    const onEvent = (e) => {
      const detail = e?.detail || {}
      const evaluation = detail.evaluation
      if (!evaluation || typeof evaluation !== 'object') return
      const id = ++toastId
      setToasts((prev) => [...prev, { id, evaluation, context: detail.context || {} }])
      timers.current[id] = setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
        delete timers.current[id]
      }, 6000)
    }
    window.addEventListener(AI_COACH_EVENT, onEvent)
    return () => {
      window.removeEventListener(AI_COACH_EVENT, onEvent)
      Object.values(timers.current).forEach((t) => clearTimeout(t))
      timers.current = {}
    }
  }, [])

  return (
    <div className="pointer-events-none fixed bottom-24 right-4 z-[70] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2.5">
      {toasts.map((t) => {
        const { evaluation, context } = t
        return (
          <div
            key={t.id}
            className="pointer-events-auto rounded-2xl border border-white/10 bg-[#0B1220] p-4 shadow-2xl"
          >
            <div className="flex items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${ratingStyle(evaluation.rating)}`}>
                {ratingLabel(evaluation.rating)}
              </span>
              {context?.module && (
                <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-500">{context.module}</span>
              )}
              {context?.date && (
                <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-500">{context.date}</span>
              )}
              <span className="ml-auto flex items-center gap-1 text-[10px] font-medium text-slate-500">
                <Sparkles className="h-3 w-3" /> AI Coach
              </span>
            </div>
            {evaluation.feedback && <p className="mt-2 text-[12px] leading-relaxed text-slate-200">{evaluation.feedback}</p>}
            {evaluation.action_tip && <p className="mt-2 text-[11px] text-slate-400"><span className="font-semibold text-slate-300">Next:</span> {evaluation.action_tip}</p>}
          </div>
        )
      })}
    </div>
  )
}
