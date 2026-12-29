import { apiGet, apiPost } from '../src/lib/apiClient.js'
import { failure, SITE } from './bridge.js'
import { verifySession } from './bridge-session.js'

async function handle(message) {
    const session = await verifySession()
    if (!session) return failure('auth_required')
    if (!session.isCurrent()) return failure('session_changed')
    if (message.type === 'site:account') return { ok: true, userId: session.id }
    if (message.userId !== session.id) return failure('session_changed')

    const poll = message.type === 'site:status'
    try {
        const data = poll
            ? await apiGet('generation-status', {
                queryParams: { idempotency_key: message.key },
                timeoutMs: 8000,
            })
            : await apiPost('generate-reply', message.input, { timeoutMs: 25000 })
        // The website may refresh a token while a paid generation is running.
        if (!session.isCurrent()) {
            const refreshed = await verifySession().catch(() => null)
            if (refreshed?.id !== session.id || !refreshed.isCurrent()) {
                return { ...failure('session_changed'), pending: true }
            }
        }
        if (data?.status === 'running') return failure('generation_pending')
        if (data?.status === 'failed') return { ...failure(data.code), terminal: true }
        if (data?.status !== 'success' || !Array.isArray(data.replies)) return failure('generation_pending')
        const replies = data.replies.filter(text => typeof text === 'string' && text.trim())
        if (!replies.length) return failure('generation_failed')
        const result = { ok: true, replies }
        if (Number.isFinite(data.remaining_credits)) result.remainingCredits = data.remaining_credits
        return result
    } catch (error) {
        if (error.status === 401) return failure('auth_required')
        if (error.status === 402) return failure('insufficient_credits')
        if (error.status === 429) return failure('rate_limited')
        if ((poll && error.status === 404) || ['network_error', 'request_timeout'].includes(error.code)
            || (error.status >= 500 && error.code === 'request_failed')) {
            return failure('generation_pending')
        }
        return failure(error.code)
    }
}

const runtime = globalThis.chrome.runtime
if (window.top === window && location.origin === SITE) {
    runtime.onMessage.addListener((message, sender, respond) => {
        if (sender.id !== runtime.id || sender.tab || !['site:account', 'site:generate', 'site:status'].includes(message?.type)) return
        handle(message).then(respond, () => respond(failure('auth_unavailable')))
        return true
    })
}
