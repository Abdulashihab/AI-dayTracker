export const AI_COACH_EVENT = 'daytracker:ai-coach'

export function notifyAiCoach(evaluation, context = {}) {
  window.dispatchEvent(new CustomEvent(AI_COACH_EVENT, { detail: { evaluation, context } }))
}
