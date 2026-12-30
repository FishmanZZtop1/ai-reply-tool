import { BILLING_HASHES } from '../src/lib/extensionBilling.js'
import { HOSTS } from './hosts.js'
import { failure, generationInput, SITE } from './bridge.js'

const { runtime, storage, tabs, action } = globalThis.chrome
const storageReady = storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).then(() => true, () => false)
const topFrame = { frameId: 0 }
const supported = new Set(HOSTS.map(host => `https://${host}`))

function trustedHost(sender) {
    if (sender.id !== runtime.id || sender.frameId !== 0 || sender.tab?.id == null || sender.tab.incognito) return false
    try {
        const url = new URL(sender.url)
        return url.protocol === 'https:' && supported.has(url.origin) && sender.origin === url.origin
    } catch {
        return false
    }
}

const loginUrl = SITE + '/#extension-login'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function siteTabs() {
    const candidates = await tabs.query({ url: `${SITE}/*` })
    return candidates.filter(tab => !tab.incognito && !tab.discarded && tab.url?.startsWith(`${SITE}/`))
}

async function showLogin(candidates) {
    const existing = (candidates ?? await siteTabs()).find(tab => tab.url === SITE + '/' || tab.url === loginUrl)
    if (existing) await tabs.update(existing.id, { active: true, url: loginUrl })
    else await tabs.create({ url: loginUrl })
}

async function probe(tab) {
    try {
        const account = await tabs.sendMessage(tab.id, { type: 'site:account' }, topFrame)
        if (account?.ok && account.userId) return { tabId: tab.id, userId: account.userId }
        if (account?.code) return failure(account.code)
    } catch {
        // A stale tab or newly opened document may not have a companion yet.
    }
    return null
}

let openingSite
async function openSite() {
    // Only an explicit action can open a tab. The website owns authentication.
    const tab = await tabs.create({ url: loginUrl, active: false })
    for (let attempt = 0; attempt < 40; attempt++) {
        const account = await probe(tab)
        if (account) {
            if (account.code === 'auth_required') await tabs.update(tab.id, { active: true })
            return account
        }
        await wait(250)
    }
    return failure('site_refresh_required')
}

async function findAccount(interactive) {
    if (openingSite) return openingSite
    const candidates = await siteTabs()
    for (const tab of candidates) {
        const account = await probe(tab)
        if (!account) continue
        if (interactive && account.code === 'auth_required') {
            await showLogin(candidates)
        }
        return account
    }
    if (!interactive) return { ok: true, signedIn: false, needsLogin: false }
    openingSite ??= openSite().finally(() => { openingSite = null })
    return openingSite
}

// Serialize read/modify/write operations so simultaneous requests from two chats
// cannot overwrite each other's drafts or race a clear.
let historyQueue = Promise.resolve()
function historyFor(userId, operation, entry) {
    const key = `drafts:${userId}`
    const task = historyQueue.then(async () => {
        if (!await storageReady) throw new Error('Storage unavailable')
        if (operation === 'clearHistory') {
            await storage.local.remove(key)
            return []
        }
        const items = (await storage.local.get(key))[key] ?? []
        if (entry && !items.some(item => item.id === entry.id)) {
            await storage.local.set({ [key]: [entry, ...items].slice(0, 20) })
        }
        return items
    })
    historyQueue = task.catch(() => {})
    return task
}

async function generate({ tabId, userId }, input, checkOnly) {
    const key = input.idempotency_key
    const slot = `pending:${key}`
    let checking = checkOnly
    try {
        const owner = (await storage.session.get(slot))[slot]
        if (owner && owner !== userId) return { ...failure('session_changed'), pending: true }
        // Only the account ID is stored alongside the request ID. No text or tokens.
        if (!owner) await storage.session.set({ [slot]: userId })
        else checking = true
    } catch {
        return { ...failure('storage_unavailable'), pending: checking }
    }
    const deadline = Date.now() + 60000
    let result
    try {
        result = checking
            ? failure('generation_pending')
            : await tabs.sendMessage(tabId, { type: 'site:generate', userId, input }, topFrame)
        // The POST may already have charged the account. Only query that original key.
        for (let attempt = 0; result?.code === 'generation_pending' && attempt < 16 && Date.now() < deadline; attempt++) {
            checking = true
            if (attempt) await wait(1800)
            result = await tabs.sendMessage(tabId, { type: 'site:status', userId, key }, topFrame)
        }
    } catch {
        return { ...failure('generation_pending'), pending: true }
    }

    if (result?.code === 'auth_required') await showLogin().catch(() => {})
    // A rejected initial POST can be corrected. An interrupted status check
    // must retain its key until the server confirms success or failure.
    if (!result || result.pending || (checking && !result.ok && !result.terminal)) {
        return { ...failure(result?.code ?? 'generation_pending'), pending: true }
    }
    await storage.session.remove(slot).catch(() => {})
    if (!result.ok) return failure(result.code)
    const { replies, remainingCredits } = result
    const entry = { id: key, createdAt: new Date().toISOString(), message: input.message, replies, input }
    const historySaved = await historyFor(userId, 'save', entry).then(() => true, () => false)
    return { ok: true, signedIn: true, replies, remainingCredits, historySaved }
}

async function handle(message) {
    const { type } = message
    if (type === 'login' || Object.hasOwn(BILLING_HASHES, type)) {
        if (type === 'login') await showLogin()
        else await tabs.create({ url: SITE + '/' + BILLING_HASHES[type] })
        return { ok: true, signedIn: false }
    }
    const needsInput = type === 'generate' || type === 'check'
    const input = needsInput && generationInput(message.input)
    if (needsInput && !input) return failure('invalid_input')
    const account = await findAccount(type !== 'account')
    if (!account.userId) {
        if (type === 'account' && account.code === 'auth_required') return { ok: true, signedIn: false, needsLogin: true }
        return type === 'check' ? { ...account, pending: true } : account
    }
    if (type === 'account') return { ok: true, signedIn: true }
    if (needsInput) return generate(account, input, type === 'check')
    const history = await historyFor(account.userId, type).catch(() => null)
    if (!history) return failure('storage_unavailable')
    // A queued storage read can finish after sign-out or an account switch.
    if (history.length) {
        const current = await tabs.sendMessage(account.tabId, { type: 'site:account' }, topFrame)
        if (current?.userId !== account.userId) return failure('session_changed')
    }
    return {
        ok: true,
        signedIn: true,
        history: history.map(({ id, createdAt, message, replies, input }) => ({
            id, createdAt, message, replies, input: generationInput(input),
        })),
    }
}

runtime.onMessage.addListener((message, sender, respond) => {
    if (!trustedHost(sender) || !['account', 'generate', 'check', 'history', 'clearHistory', 'login', ...Object.keys(BILLING_HASHES)].includes(message?.type)) {
        respond(failure('forbidden'))
        return
    }
    handle(message).then(respond, () => respond({
        ...failure('site_refresh_required'), pending: message.type === 'check',
    }))
    return true
})

action.onClicked.addListener(async tab => {
    if (tab.incognito) return
    // Chrome can omit tab.url when only the static content script is authorized.
    if (!tab.url || supported.has(new URL(tab.url).origin)) {
        try {
            await tabs.sendMessage(tab.id, { type: 'toggleSidebar' }, topFrame)
            return
        } catch {
            // No receiver until a tab that predates installation has been refreshed.
        }
    }
    await tabs.create({ url: `${SITE}/` })
})
