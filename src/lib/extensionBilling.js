// No redirects from message payloads. Old installs still open #extension-pricing.
export const BILLING_HASHES = Object.freeze({
    pricing: '#extension-pricing',
    subscribe: '#extension-subscribe',
    credits: '#extension-credits',
})

export function extensionPlan(hash) {
    if (hash === BILLING_HASHES.subscribe) return 'monthly_pro_auto'
    if (hash === BILLING_HASHES.credits) return 'credit_pack_starter'
    return ''
}

// OAuth can reload this tab. Restore a selection only, never an instruction to pay.
const storageKey = 'ai_reply_checkout_selection'
const knownPlans = ['credit_pack_starter', 'monthly_pro_auto', 'monthly_pro_once', 'lifetime_pro']
const ttl = 15 * 60 * 1000

export function rememberPlan(plan) {
    try {
        if (!knownPlans.includes(plan)) return window.sessionStorage.removeItem(storageKey)
        window.sessionStorage.setItem(storageKey, JSON.stringify({ plan, time: Date.now() }))
    } catch { /* Sign-in still works when storage is unavailable. */ }
}

export function takePlan() {
    try {
        const raw = window.sessionStorage.getItem(storageKey)
        window.sessionStorage.removeItem(storageKey)
        const { plan, time } = JSON.parse(raw || '{}')
        const age = Date.now() - time
        if (knownPlans.includes(plan) && Number.isFinite(time) && age >= 0 && age < ttl) return plan
    } catch { /* Discard stale or corrupt selections. */ }
    return ''
}
