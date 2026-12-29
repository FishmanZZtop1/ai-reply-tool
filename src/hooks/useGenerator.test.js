import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useGenerator } from './useGenerator.js'

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }))
vi.mock('../lib/supabaseClient', () => ({
    assertSupabaseConfigured() {},
    supabase: { auth: { getSession } },
}))

const api = 'https://project.supabase.co/functions/v1/'
const config = { message: 'Are we still on for Tuesday?', variations: 1 }
const result = { status: 'success', request_id: 'test-id', replies: ['Yes, see you then.'], remaining_credits: 0 }
const session = id => ({ data: { session: { user: { id }, access_token: 'test-only' } } })
let hook, onSuccess, request

beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co/')
    request = vi.fn(async () => Response.json(result))
    vi.stubGlobal('fetch', request)
    getSession.mockResolvedValue(session('alice'))
    onSuccess = vi.fn()
    function Probe() {
        hook = useGenerator({ onSuccess, userId: 'alice' })
        return null
    }
    renderToString(createElement(Probe))
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    getSession.mockReset()
})

it('submits a single UUID with automatic language and blocks double clicks', async () => {
    const first = hook.generateReplies(config)
    expect(await hook.generateReplies(config)).toBeNull()
    expect(await first).toEqual(result)
    expect(request).toHaveBeenCalledExactlyOnceWith(api + 'generate-reply', expect.objectContaining({ method: 'POST' }))
    const body = JSON.parse(request.mock.calls[0][1].body)
    expect(body.language).toBe('auto')
    expect(body.idempotency_key).toMatch(/^[a-f\d-]{36}$/)
    expect(onSuccess).toHaveBeenCalledOnce()
})

it.each(['timeout', 'network', 'running'])('only polls the original key after %s', async mode => {
    vi.useFakeTimers()
    request.mockImplementationOnce(async () => {
        if (mode === 'network') throw new TypeError('connection lost')
        if (mode === 'timeout') throw new DOMException('timeout', 'AbortError')
        return Response.json({ status: 'running' })
    }).mockResolvedValueOnce(Response.json({}, { status: 404 }))
    const reply = hook.generateReplies(config)
    await vi.runAllTimersAsync()
    expect(await reply).toEqual(result)
    const key = JSON.parse(request.mock.calls[0][1].body).idempotency_key
    const statusUrl = api + 'generation-status?idempotency_key=' + key
    expect(request.mock.calls.map(([url]) => url)).toEqual([api + 'generate-reply', statusUrl, statusUrl])
    expect(request.mock.calls.map(([, init]) => init.method)).toEqual(['POST', 'GET', 'GET'])
    expect(hook.isPending(config)).toBe(false)
})

it('keeps the request key through poll exhaustion and checks only a matching draft', async () => {
    vi.useFakeTimers()
    request.mockImplementation(async () => Response.json({ status: 'running' }))
    const reply = hook.generateReplies(config)
    await vi.runAllTimersAsync()
    expect(await reply).toBeNull()
    expect(hook.isPending(config)).toBe(true)
    expect(hook.isPending({ ...config, message: 'A different draft' })).toBe(false)
    request.mockResolvedValueOnce(Response.json(result))
    expect(await hook.generateReplies(config)).toEqual(result)
    expect(request.mock.calls.filter(([, init]) => init.method === 'POST')).toHaveLength(1)
    expect(hook.isPending(config)).toBe(false)
})

it('stops on an account switch and resumes with the original account', async () => {
    getSession.mockResolvedValueOnce(session('alice')).mockResolvedValueOnce(session('bob'))
    request.mockResolvedValueOnce(Response.json({ status: 'running' }))
    expect(await hook.generateReplies(config)).toBeNull()
    expect(request).toHaveBeenCalledOnce()
    expect(hook.isPending(config)).toBe(true)
    expect(await hook.generateReplies(config)).toEqual(result)
    expect(request.mock.calls[1][1].method).toBe('GET')
})

it('keeps terminal failures terminal until a new explicit generation', async () => {
    request.mockResolvedValueOnce(Response.json({ status: 'running' }))
        .mockResolvedValueOnce(Response.json({ status: 'failed', error: 'Request failed.' }))
    expect(await hook.generateReplies(config)).toBeNull()
    expect(hook.isPending(config)).toBe(false)
    expect(request).toHaveBeenCalledTimes(2)
    expect(await hook.generateReplies(config)).toEqual(result)
    expect(JSON.parse(request.mock.calls[2][1].body).idempotency_key)
        .not.toBe(JSON.parse(request.mock.calls[0][1].body).idempotency_key)
})
