import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SITE } from './bridge.js'
import { HOSTS } from './hosts.js'

// Mirror the companion-only build alias. All browser APIs and site responses are synthetic.
vi.mock('../src/lib/supabaseClient', () => import('./bridge-session.js'))

const origin = 'https://mail.google.com'
const sender = { id: 'extension', frameId: 0, tab: { id: 9 }, origin, url: origin + '/mail' }
const input = {
    message: 'When are you free?', notes: 'Tomorrow', variations: 1,
    thinking: 'auto', idempotency_key: crypto.randomUUID(),
    options: { role: 'Friend', style: 'Warm', scene: 'Chat', length: 'Shorter', emoji: false },
}
const success = { status: 'success', replies: ['Tomorrow!'], remaining_credits: 100, ignored: 'sensitive' }
const api = 'https://example.supabase.co'
const siteTab = { id: 7, url: SITE + '/' }
let background, companion, click, tabs, store, local, session, token, request, backend

function send(type, payload = input, source = sender) {
    return new Promise(resolve => background({ type, input: payload }, source, resolve))
}

beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_SUPABASE_URL', api)
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-test')
    token = 'test-token-a'
    store = {}
    local = {
        setAccessLevel: vi.fn(async () => {}),
        get: vi.fn(async key => ({ [key]: store[key] })),
        set: vi.fn(async values => Object.assign(store, values)),
        remove: vi.fn(async key => delete store[key]),
    }
    const entries = {}
    session = {
        get: vi.fn(async key => ({ [key]: entries[key] })),
        set: vi.fn(async values => Object.assign(entries, values)),
        remove: vi.fn(async key => delete entries[key]),
    }
    tabs = {
        query: vi.fn(async () => [siteTab]),
        create: vi.fn(async () => siteTab),
        update: vi.fn(async () => siteTab),
        sendMessage: vi.fn((tabId, message) => new Promise(resolve => {
            if (tabId === siteTab.id) companion(message, { id: 'extension' }, resolve)
            else resolve()
        })),
    }
    const listeners = []
    vi.stubGlobal('chrome', {
        tabs, storage: { local, session }, action: { onClicked: { addListener(fn) { click = fn } } },
        runtime: { id: 'extension', onMessage: { addListener(fn) { listeners.push(fn) } } },
    })
    vi.stubGlobal('window', globalThis)
    vi.stubGlobal('top', globalThis)
    vi.stubGlobal('location', { origin: SITE })
    vi.stubGlobal('localStorage', {
        getItem(key) {
            expect(key).toBe('sb-example-auth-token')
            return JSON.stringify({ access_token: token, refresh_token: 'never-use', user: { id: 'untrusted' } })
        },
    })
    backend = vi.fn(async () => Response.json(success))
    request = vi.fn(async (url, options) => {
        expect(options.headers.Authorization).toBe('Bearer ' + token)
        if (String(url) === api + '/auth/v1/user') return Response.json({ id: token.endsWith('a') ? 'alice' : 'bob' })
        return backend(url, options)
    })
    vi.stubGlobal('fetch', request)
    await import('./background.js')
    await import('./companion.js')
    ;[background, companion] = listeners
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
})

it('only accepts its own supported top frames and fixed actions', async () => {
    for (const override of [
        { frameId: 1 }, { id: 'other' }, { tab: { id: 1, incognito: true } }, { origin: 'null' },
        { url: 'https://mail.google.com.invalid/' }, { url: 'http://mail.google.com/' }, { url: SITE }, { url: 'blob:https://mail.google.com/test' },
    ]) expect(await send('login', null, { ...sender, ...override })).toMatchObject({ code: 'forbidden' })
    expect(await send('site:generate')).toMatchObject({ code: 'forbidden' })
    expect(tabs.create).not.toHaveBeenCalled()
    expect(tabs.query).not.toHaveBeenCalled()
    for (const host of HOSTS) {
        const url = 'https://' + host
        expect(await send('account', null, { ...sender, origin: url, url })).toEqual({ ok: true, signedIn: true })
    }
    const respond = vi.fn()
    companion({ type: 'site:account' }, sender, respond)
    expect(respond).not.toHaveBeenCalled()
})

it('does not open a site on account lookup and distinguishes missing or stale tabs from sign-out', async () => {
    tabs.query.mockResolvedValueOnce([])
    expect(await send('account')).toEqual({ ok: true, signedIn: false, needsLogin: false })
    tabs.sendMessage.mockRejectedValueOnce(new Error('No receiver'))
    expect(await send('account')).toMatchObject({ needsLogin: false })
    token = null
    expect(await send('account')).toMatchObject({ signedIn: false, needsLogin: true })
    expect(tabs.create).not.toHaveBeenCalled()
    expect(tabs.update).not.toHaveBeenCalled()
    await send('login')
    await send('pricing')
    expect(tabs.update).toHaveBeenCalledExactlyOnceWith(siteTab.id, { active: true, url: SITE + '/#extension-login' })
    expect(tabs.create.mock.calls).toEqual([[{ url: SITE + '/#extension-pricing' }]])
    await click({ id: sender.tab.id, url: sender.url })
    expect(tabs.sendMessage).toHaveBeenLastCalledWith(9, { type: 'toggleSidebar' }, { frameId: 0 })
    await click({ id: 8, url: 'https://unsupported.test/' })
    expect(tabs.create).toHaveBeenLastCalledWith({ url: SITE + '/' })
})

it('rejects malformed input before reading the website session', async () => {
    for (const change of [
        { message: '', notes: '' }, { message: 'a'.repeat(6001) }, { variations: 6 },
        { thinking: 'other' }, { idempotency_key: 'bad' }, { options: { ...input.options, emoji: 'true' } },
    ]) expect(await send('generate', { ...input, ...change })).toMatchObject({ code: 'invalid_input' })
    expect(tabs.query).not.toHaveBeenCalled()
})

it('only forwards whitelisted reply fields and saves success under a verified account', async () => {
    expect(await send('generate', { ...input, language: 'fr', token: 'sensitive' })).toEqual({
        ok: true, signedIn: true, replies: success.replies, remainingCredits: 100, historySaved: true,
    })
    expect(local.setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' })
    expect(backend).toHaveBeenCalledWith(api + '/functions/v1/generate-reply', expect.objectContaining({ method: 'POST' }))
    expect(JSON.parse(backend.mock.calls[0][1].body)).toMatchObject(input)
    expect(JSON.parse(backend.mock.calls[0][1].body)).not.toHaveProperty('language')
    expect(Object.keys(store)).toEqual(['drafts:alice'])
    expect(JSON.stringify([tabs.sendMessage.mock.calls, store])).not.toMatch(/test-token|never-use|sensitive|untrusted/)
    const expected = [{ id: input.idempotency_key, message: input.message, replies: success.replies, input }]
    expect((await send('history')).history).toMatchObject(expected)
    token = 'test-token-b'
    expect((await send('history')).history).toEqual([])
    await send('clearHistory')
    token = null
    expect(await send('history')).toMatchObject({ code: 'auth_required' })
    token = 'test-token-a'
    expect((await send('history')).history).toMatchObject(expected)
    await send('clearHistory')
    expect(store).toEqual({})
})

it('serializes concurrent writes, deduplicates by key and keeps only the newest 20', async () => {
    const inputs = Array.from({ length: 22 }, (_, i) => ({ ...input, message: String(i), idempotency_key: crypto.randomUUID() }))
    await Promise.all(inputs.map(item => send('generate', item)))
    await send('generate', inputs[21])
    const { history } = await send('history')
    expect(history.map(entry => entry.message)).toEqual(inputs.slice(2).reverse().map(item => item.message))
})

it.each(['running', 'timeout'])('recovers from %s via GET only, including a temporarily missing row', async mode => {
    vi.useFakeTimers()
    backend.mockImplementationOnce(async () => {
        if (mode === 'timeout') throw new DOMException('timeout', 'AbortError')
        return Response.json({ status: 'running' })
    }).mockResolvedValueOnce(Response.json({}, { status: 404 }))
    const pending = send('generate')
    await vi.runAllTimersAsync()
    expect(await pending).toMatchObject({ ok: true, replies: success.replies })
    expect(backend.mock.calls.map(([, options]) => options.method)).toEqual(['POST', 'GET', 'GET'])
    for (const [url] of backend.mock.calls.slice(1)) {
        expect(url).toBe(api + '/functions/v1/generation-status?idempotency_key=' + input.idempotency_key)
    }
})

it('stops bounded polling without a second charge or saving a pending draft', async () => {
    vi.useFakeTimers()
    backend.mockImplementation(async () => Response.json({ status: 'running' }))
    const pending = send('generate')
    await vi.runAllTimersAsync()
    expect(await pending).toMatchObject({ code: 'generation_pending' })
    expect(backend.mock.calls.filter(([, options]) => options.method === 'POST')).toHaveLength(1)
    expect(store).toEqual({})
})

it('keeps private errors, failed generations and stale sessions out of history', async () => {
    backend.mockResolvedValueOnce(Response.json({ error: 'sensitive' }, { status: 402 }))
    expect(await send('generate')).toMatchObject({ code: 'insufficient_credits' })
    backend.mockResolvedValueOnce(Response.json({ status: 'failed', error: 'sensitive', code: 'sensitive' }))
    expect(await send('generate')).toMatchObject({ code: 'generation_failed' })
    backend.mockImplementationOnce(async () => {
        token = null
        return Response.json(success)
    })
    expect(await send('generate')).toMatchObject({ code: 'session_changed' })
    expect(store).toEqual({})
})

it('keeps a paid result available if local history cannot be saved', async () => {
    local.set.mockRejectedValueOnce(new Error('quota'))
    expect(await send('generate')).toMatchObject({ ok: true, replies: success.replies, historySaved: false })
    expect((await send('history')).history).toEqual([])
})

it('checks a previous request explicitly without ever posting again', async () => {
    expect(await send('check')).toMatchObject({ ok: true, replies: success.replies })
    expect(backend).toHaveBeenCalledExactlyOnceWith(
        api + '/functions/v1/generation-status?idempotency_key=' + input.idempotency_key,
        expect.objectContaining({ method: 'GET' }),
    )
    expect((await send('history')).history[0].id).toBe(input.idempotency_key)
})

it('accepts website token rotation only after verifying the same account again', async () => {
    backend.mockImplementationOnce(async () => {
        token = 'rotated-a'
        return Response.json(success)
    })
    expect(await send('generate')).toMatchObject({ ok: true, replies: success.replies })
    backend.mockImplementationOnce(async () => {
        token = 'rotated-b'
        return Response.json(success)
    })
    expect(await send('generate')).toMatchObject({ code: 'session_changed' })
    expect((await send('history')).history).toEqual([])
})

it('does not disclose history when sign-out races a delayed storage read', async () => {
    await send('generate')
    local.get.mockImplementationOnce(async () => {
        token = null
        return store
    })
    const response = await send('history')
    expect(response).toMatchObject({ code: 'session_changed' })
    expect(response.history).toBeUndefined()
})

it('opens one inactive website on demand, waits for its companion and continues a signed-in request', async () => {
    vi.useFakeTimers()
    tabs.query.mockResolvedValue([])
    tabs.sendMessage.mockRejectedValueOnce(new Error('Document loading'))
    const generate = send('generate')
    const history = send('history')
    await vi.runAllTimersAsync()
    expect(await generate).toMatchObject({ ok: true, replies: success.replies })
    expect(await history).toMatchObject({ ok: true })
    expect(tabs.create).toHaveBeenCalledExactlyOnceWith({ url: SITE + '/#extension-login', active: false })
    expect(tabs.update).not.toHaveBeenCalled()
    expect(backend).toHaveBeenCalledOnce()
})

it('focuses the existing login page on sign-out without submitting a draft or opening twice', async () => {
    tabs.query.mockResolvedValueOnce([])
    token = null
    expect(await send('generate')).toMatchObject({ code: 'auth_required' })
    expect(tabs.create).toHaveBeenCalledOnce()
    expect(tabs.update).toHaveBeenCalledExactlyOnceWith(siteTab.id, { active: true })
    expect(backend).not.toHaveBeenCalled()
    token = 'test-token-a'
    expect(await send('generate')).toMatchObject({ ok: true })
    expect(tabs.create).toHaveBeenCalledOnce()
})

it('keeps pending requests bound to the original account across sign-out and tab loss', async () => {
    backend.mockImplementationOnce(async () => {
        token = null
        return Response.json({ status: 'running' })
    })
    expect(await send('generate')).toMatchObject({ code: 'session_changed', pending: true })
    expect(session.set).toHaveBeenCalledWith({ ['pending:' + input.idempotency_key]: 'alice' })
    expect(await send('check')).toMatchObject({ code: 'auth_required', pending: true })
    token = 'test-token-b'
    expect(await send('check')).toMatchObject({ code: 'session_changed', pending: true })
    expect(backend).toHaveBeenCalledOnce()
    token = 'test-token-a'
    tabs.query.mockResolvedValueOnce([])
    expect(await send('check')).toMatchObject({ ok: true, replies: success.replies })
    expect(backend.mock.calls.map(([, init]) => init.method)).toEqual(['POST', 'GET'])
    expect(session.remove).toHaveBeenCalledWith('pending:' + input.idempotency_key)
})

it('does not post or retry when no site script connects', async () => {
    vi.useFakeTimers()
    tabs.query.mockResolvedValue([])
    tabs.sendMessage.mockRejectedValue(new Error('No receiver'))
    const reply = send('check')
    await vi.runAllTimersAsync()
    expect(await reply).toMatchObject({ code: 'site_refresh_required', pending: true })
    expect(tabs.create).toHaveBeenCalledOnce()
    expect(backend).not.toHaveBeenCalled()
})

it('does not strand an initial authentication rejection in a poll for a nonexistent request', async () => {
    backend.mockResolvedValueOnce(Response.json({ code: 'auth_required' }, { status: 401 }))
    const rejected = await send('generate')
    expect(rejected.code).toBe('auth_required')
    expect(rejected.pending).toBeFalsy()
    expect(tabs.update).toHaveBeenCalledOnce()
    expect(await send('generate')).toMatchObject({ ok: true })
    expect(backend.mock.calls.map(([, init]) => init.method)).toEqual(['POST', 'POST'])
})

it.each([401, 429])('keeps the original request when status check returns %i', async status => {
    backend.mockResolvedValueOnce(Response.json({ status: 'running' }))
        .mockResolvedValueOnce(Response.json({}, { status }))
    expect(await send('generate')).toMatchObject({ ok: false, pending: true })
    expect(await send('check')).toMatchObject({ ok: true })
    expect(backend.mock.calls.map(([, init]) => init.method)).toEqual(['POST', 'GET', 'GET'])
})

it('clears the pending flag for a confirmed server failure', async () => {
    backend.mockResolvedValueOnce(Response.json({ status: 'running' }))
        .mockResolvedValueOnce(Response.json({ status: 'failed', code: 'model_error' }))
    const response = await send('generate')
    expect(response.code).toBe('generation_failed')
    expect(response.pending).toBeFalsy()
    expect(session.remove).toHaveBeenCalledWith('pending:' + input.idempotency_key)
    expect(store).toEqual({})
})

it('omits legacy language settings from restored history and the current draft', async () => {
    store['drafts:alice'] = [{
        id: input.idempotency_key, createdAt: new Date().toISOString(), language: 'fr',
        message: input.message, replies: success.replies, input: { ...input, language: 'fr' },
    }]
    const { history } = await send('history')
    expect(history[0]).not.toHaveProperty('language')
    expect(history[0].input).not.toHaveProperty('language')
})

it('opens only the intended website plan and never passes arbitrary checkout input', async () => {
    for (const [type, hash] of [['subscribe', '#extension-subscribe'], ['credits', '#extension-credits']]) {
        expect(await send(type, { url: 'https://invalid.example' })).toMatchObject({ ok: true })
        expect(tabs.create).toHaveBeenLastCalledWith({ url: SITE + '/' + hash })
        expect(await send(type, null, { ...sender, frameId: 1 })).toMatchObject({ code: 'forbidden' })
    }
    expect(await send('constructor')).toMatchObject({ code: 'forbidden' })
    expect(tabs.create).toHaveBeenCalledTimes(2)
    expect(backend).not.toHaveBeenCalled()
})
