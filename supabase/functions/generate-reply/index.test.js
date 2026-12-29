import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveReplyPreferences } from '../_shared/reply-preferences.ts'

const defaultModel = 'gpt-5.4-mini'
const input = { message: 'Can we meet Friday?', notes: '', variations: 1 }

describe('thinking options', () => {
  it.each([
    ['auto', 'low'], ['quick', 'none'], ['deep', 'high'],
  ])('maps %s to its intended effort', (thinking, effort) => {
    expect(resolveReplyPreferences(defaultModel, thinking)).toEqual({ ok: true, effort })
  })
  it('also supports the pinned model snapshot', () => {
    expect(resolveReplyPreferences('gpt-5.4-mini-2026-03-17', 'quick')).toEqual({ ok: true, effort: 'none' })
  })
})

// Run the real handler with isolated auth, ledger and model substitutes. Never call a provider.
const createAdminClient = vi.hoisted(() => vi.fn())
vi.mock('../_shared/supabase.ts', () => ({ createAdminClient }))
vi.mock('../_shared/auth.ts', () => ({ requireUser: async () => ({ id: 'test-user' }) }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function invoke(options = {}, {
  model, apiKey = 'fixture-only', replay = false, retry = false, failure = false, balance = 500, fault,
} = {}) {
  const rpc = vi.fn(async (name, args) => {
    if (name === 'refresh_timed_credits' && fault === 'wallet') return { error: { message: 'Unavailable' } }
    if (name === 'settle_generation') {
      const { p_status: status, p_replies: replies } = args
      if (fault === 'offline' || (fault === 'ledger' && status === 'success')) return { error: { message: 'Write failed' } }
      if (records.generation_events.status === 'running') {
        records.generation_events.status = status
        records.credit_ledger.metadata = { replies, refund_applied: status !== 'success' }
        if (fault === 'response') throw new Error('Response lost after commit')
      }
      return { data: records.generation_events.status }
    }
    return { data: name === 'enforce_rate_limit' ? true : { timed_credits: 0, permanent_credits: balance - 100, total_credits: balance - 100 } }
  })
  const insert = vi.fn(async fields => {
    if (fault === 'duplicate') return { error: { code: '23505' } }
    records.generation_events = { ...fields }
    return {}
  })
  const records = {
    wallets: { permanent_credits: balance },
    generation_events: replay ? { status: 'success', language: 'en' } : null,
    credit_ledger: { id: 'test-charge', metadata: replay ? { replies: ['Existing reply.'] } : {} },
  }
  if (replay === 'model_error') {
    records.generation_events.status = 'model_error'
    records.credit_ledger.metadata = { error_code: 'model_error', error_message: 'Internal billing detail' }
  }
  const from = table => ({
    select() { return this },
    eq() { return this },
    contains() { return this },
    order() { return this },
    limit() { return this },
    update(fields) { Object.assign(records[table] ??= {}, fields); return this },
    insert,
    maybeSingle: async () => table === 'credit_ledger' && fault === 'lookup' ? { error: { message: 'Unavailable' } } : { data: records[table] },
  })
  createAdminClient.mockReturnValue({ from, rpc })
  const requests = []
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    requests.push({ url, headers: init.headers, ...JSON.parse(init.body) })
    if (fault === 'timeout') throw new DOMException('Timeout', 'AbortError')
    if (fault === 'fetch') throw new Error('Network unavailable')
    if (failure) return Response.json({ error: { message: 'Internal billing detail' } }, { status: 503 })
    const replies = [retry && requests.length === 1 ? 'I can help you draft a response.' : 'Friday works.']
    if (fault === 'refusal') return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'Declined' }] }] })
    const text = fault === 'malformed' ? 'invalid content' : JSON.stringify({ replies })
    return Response.json({ status: fault === 'incomplete' ? 'incomplete' : 'completed', output: [
      { type: 'reasoning', summary: [] }, { type: 'message', content: [{ type: 'output_text', text }] },
    ] })
  }))
  let handler
  vi.stubGlobal('Deno', {
    env: { get: key => ({ OPENAI_MODEL: model, OPENAI_API_KEY: apiKey })[key] },
    serve: callback => { handler = callback },
  })
  await import('./index.ts')
  const response = await handler(new Request('https://example.invalid/generate-reply', {
    method: 'POST', body: JSON.stringify({ ...input, ...options }),
  }))
  const charges = rpc.mock.calls.filter(([name]) => name === 'charge_generation')
  const refunds = rpc.mock.calls.filter(([name, args]) => name === 'settle_generation' && args.p_status !== 'success')
  return { status: response.status, body: await response.json(), requests, rpc, insert, charges, refunds, records }
}

describe('generate-reply', () => {
  it.each([
    [{ thinking: 'fast' }, {}, 400, 'validation_error'],
    [{ thinking: false }, {}, 400, 'validation_error'],
    [{ thinking: 'quick' }, { model: 'unknown' }, 503, 'model_unavailable'],
    [{ thinking: 'deep' }, { model: 'unknown' }, 503, 'model_unavailable'],
    [{}, { apiKey: null }, 503, 'missing_env'],
    [{}, { apiKey: '  ' }, 503, 'missing_env'],
    [{}, { model: 'unsupported-mini' }, 503, 'model_unavailable'],
    [{}, { model: 'unsupported-pro' }, 503, 'model_unavailable'],
  ])('rejects %j / %j before event creation and billing', async (options, config, expected, code) => {
    const { status, body, requests, rpc, insert } = await invoke(options, config)
    expect(status).toBe(expected)
    expect(body.code).toBe(code)
    if (code === 'missing_env') expect(body.error).not.toContain('API_KEY')
    expect(insert).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
    expect(requests).toEqual([])
  })

  it('generates a normal reply with the default model and records exactly one charge', async () => {
    const { status, body, requests, charges, refunds, records, insert } = await invoke()
    expect(status).toBe(200)
    expect(body).toMatchObject({
      status: 'success', language: 'en', replies: ['Friday works.'], credits_charged: 100, remaining_credits: 400,
    })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ status: 'running', model: defaultModel }))
    expect(records.generation_events.status).toBe('success')
    expect(records.credit_ledger.metadata.replies).toEqual(body.replies)
    expect(requests).toHaveLength(1)
    const [request] = requests
    expect(request.url).toBe('https://api.openai.com/v1/responses')
    expect(request.headers.Authorization).toBe('Bearer fixture-only')
    expect(request).toMatchObject({ model: defaultModel, store: false, reasoning: { effort: 'low' } })
    expect(request.text.format).toMatchObject({ type: 'json_schema', strict: true,
      schema: { additionalProperties: false, required: ['replies'], properties: {
        replies: { type: 'array', minItems: 1, maxItems: 1, items: { type: 'string' } },
      } },
    })
    expect(charges).toHaveLength(1)
    expect(refunds).toHaveLength(0)
  })

  it.each([
    [{ message: 'こんにちは', language: 'auto' }, 'ja', 'Japanese'],
    [{ message: '你好', language: 'en' }, 'zh', 'Chinese (Simplified)'],
    [{ message: '', notes: '안녕하세요' }, 'ko', 'Korean'],
  ])('keeps the website language policy for %j', async (options, language, label) => {
    const { body, requests } = await invoke({ ...options, thinking: 'auto' })
    expect(body.language).toBe(language)
    const prompt = requests[0].input
    expect(prompt).toContain('"language_policy": "follow_original_message"')
    expect(prompt).toContain(`Output language MUST be ${label}.`)
  })

  it.each([['quick', 'none'], ['deep', 'high']])('keeps %s on a perspective retry without a second charge', async (thinking, level) => {
    const { status, requests, charges } = await invoke({ thinking }, { retry: true })
    expect(status).toBe(200)
    expect(requests).toHaveLength(2)
    for (const { reasoning } of requests) {
      expect(reasoning).toEqual({ effort: level })
    }
    expect(charges).toHaveLength(1)
  })

  it.each(['refusal', 'incomplete', 'malformed', 'wrongCount'])('rejects %s without keeping the debit', async fault => {
    const { status, refunds, requests, body } = await invoke({ variations: fault === 'wrongCount' ? 2 : 1 }, { fault })
    expect(status).toBe(502)
    expect(refunds).toHaveLength(1)
    expect(requests).toHaveLength(1)
    expect(body.replies).toBeUndefined()
  })

  it('replays a completed request even when the provider key is no longer available', async () => {
    const { body, requests, charges } = await invoke({}, { apiKey: null, replay: true })
    expect(body).toMatchObject({ idempotent_replay: true, replies: ['Existing reply.'] })
    expect(requests).toHaveLength(0)
    expect(charges).toHaveLength(0)
  })

  it('does not generate when credits are insufficient', async () => {
    const { status, body, requests, charges } = await invoke({}, { balance: 99 })
    expect(status).toBe(402)
    expect(body.code).toBe('insufficient_credits')
    expect(requests).toHaveLength(0)
    expect(charges).toHaveLength(0)
  })

  it('does not charge or settle an event created by a concurrent request', async () => {
    const { status, rpc, charges, requests } = await invoke({}, { fault: 'duplicate' })
    expect(status).toBe(202)
    expect(charges).toHaveLength(0)
    expect(rpc.mock.calls.some(([name]) => name === 'settle_generation')).toBe(false)
    expect(requests).toHaveLength(0)
  })

  it.each(['wallet', 'lookup'])('does not overwrite a successful event on a %s replay error', async fault => {
    const { status, rpc, records, requests } = await invoke({}, { replay: true, fault })
    expect(status).toBe(500)
    expect(records.generation_events.status).toBe('success')
    expect(records.credit_ledger.metadata).toEqual({ replies: ['Existing reply.'] })
    expect(rpc.mock.calls.some(([name]) => name === 'settle_generation')).toBe(false)
    expect(requests).toHaveLength(0)
  })

  it.each([['ledger', 500], ['timeout', 504], ['fetch', 500]])('settles %s failure against the original charge', async (fault, expected) => {
    const { status, records, refunds, charges, rpc } = await invoke({}, { fault })
    expect(status).toBe(expected)
    expect(refunds).toHaveLength(1)
    expect(refunds[0][1].p_request_id).toEqual(charges[0][1].p_request_id)
    expect(records.credit_ledger.metadata.refund_applied).toBe(true)
    expect(rpc.mock.calls.some(([name]) => name === 'add_credits')).toBe(false)
  })

  it('keeps a committed success if the response was lost', async () => {
    const { status, records, charges, requests } = await invoke({}, { fault: 'response' })
    expect([200, 202]).toContain(status)
    expect(records.generation_events.status).toBe('success')
    expect(records.credit_ledger.metadata).toEqual({ replies: ['Friday works.'], refund_applied: false })
    expect(charges).toHaveLength(1)
    expect(requests).toHaveLength(1)
  })

  it('returns a pollable request when settlement cannot be confirmed', async () => {
    const { status, body, records } = await invoke({ idempotency_key: 'original' }, { fault: 'offline' })
    expect(status).toBe(202)
    expect(body).toMatchObject({ status: 'running', idempotency_key: 'original', request_id: expect.any(String) })
    expect(records.generation_events.status).toBe('running')
  })

  it('conceals historical provider errors on replay', async () => {
    const { status, body, rpc } = await invoke({}, { replay: 'model_error' })
    expect(status).toBe(409)
    expect(body.details.error_code).toBe('model_error')
    expect(body.error).toMatch(/try again/i)
    expect(JSON.stringify(body)).not.toContain('Internal billing detail')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('refunds exactly once for a provider error', async () => {
    const { status, body, refunds, charges, records } = await invoke({}, { failure: true })
    expect(status).toBe(502)
    expect(body.code).toBe('model_error')
    expect(body.error).toMatch(/try again/i)
    expect(refunds[0][1].p_error_message).toBe(body.error)
    expect(JSON.stringify({ body, refunds })).not.toContain('Internal billing detail')
    expect(charges).toHaveLength(1)
    expect(refunds).toHaveLength(1)
    expect(records.credit_ledger.metadata.refund_applied).toBe(true)
  })
})
