import { GENERATION_LIMITS, normalizeGenerationInput, validateGenerationInput } from '../src/features/generation/schema.js'

export const SITE = 'https://aireplytool.com'

const errors = {
    forbidden: 'Open a supported email or chat to use AI Reply Tool.',
    invalid_input: 'Check the original message and reply options.',
    auth_required: 'Sign in to AI Reply Tool, then return here to continue.',
    auth_unavailable: 'Could not verify your account. Check your connection and try again.',
    site_refresh_required: 'Refresh your AI Reply Tool tab, then reopen the assistant.',
    session_changed: 'Switch back to the original account to continue.',
    storage_unavailable: 'Local history is unavailable. Check extension storage.',
    insufficient_credits: 'You need more credits to generate a reply.',
    rate_limited: 'Too many requests. Wait a moment before trying again.',
    thinking_unsupported: 'This model does not support that thinking mode. Choose Auto.',
    generation_pending: 'Your request may still be running. Check the same request again.',
    generation_failed: 'Could not generate a reply. Check your settings and try again.',
}

// Never forward raw backend errors, stack traces, session data or arbitrary message fields.
export function failure(code) {
    const safe = typeof code === 'string' && Object.hasOwn(errors, code) ? code : 'generation_failed'
    return { ok: false, error: errors[safe], code: safe }
}

export function generationInput(input) {
    const { message, notes = '', variations, thinking, options, idempotency_key: key } = input ?? {}
    const bounded = (value, max) => typeof value === 'string' && value.length <= max
    if (!bounded(message, GENERATION_LIMITS.messageMax) || !bounded(notes, GENERATION_LIMITS.notesMax)
        || !Number.isInteger(variations) || variations < GENERATION_LIMITS.variationsMin || variations > GENERATION_LIMITS.variationsMax
        || !['auto', 'quick', 'deep'].includes(thinking)
        || !bounded(key, 36) || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(key)
        || !['scene', 'role', 'style'].every(name => bounded(options?.[name] ?? '', 120))
        || !bounded(options?.length, 40) || typeof options.emoji !== 'boolean') return null

    const { scene, role, style, length, emoji } = options
    const request = normalizeGenerationInput({ message, notes, options: { scene, role, style, length, emoji }, variations })
    if (!validateGenerationInput(request).ok) return null
    return { message: request.message, notes: request.notes, options: request.options, variations, thinking, idempotency_key: key }
}
