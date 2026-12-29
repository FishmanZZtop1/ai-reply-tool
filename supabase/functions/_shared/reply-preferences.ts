export type ReplyEffort = 'none' | 'low' | 'high'

export function resolveReplyPreferences(model: string, thinking: unknown = 'auto') {
  if (model !== 'gpt-5.4-mini' && model !== 'gpt-5.4-mini-2026-03-17') {
    return { ok: false, code: 'model_unavailable', error: 'The configured reply model is unavailable.' } as const
  }
  if (thinking !== 'auto' && thinking !== 'quick' && thinking !== 'deep') {
    return { ok: false, code: 'validation_error', error: 'Choose Auto, Quick, or Deep.' } as const
  }
  const effort: ReplyEffort = thinking === 'quick' ? 'none' : thinking === 'deep' ? 'high' : 'low'
  return { ok: true, effort } as const
}
