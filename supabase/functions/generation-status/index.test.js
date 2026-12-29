import { afterEach, describe, expect, it, vi } from 'vitest'

const createAdminClient = vi.hoisted(() => vi.fn())
vi.mock('../_shared/supabase.ts', () => ({ createAdminClient }))
vi.mock('../_shared/auth.ts', () => ({ requireUser: async () => ({ id: 'owner' }) }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function poll({ state = 'success', ledger = null, fault, query = 'request_id=original' } = {}) {
  const rpc = vi.fn(async () => ({}))
  const reads = []
  const rows = {
    generation_events: state && { status: state, language: 'en' },
    credit_ledger: ledger,
    wallets: { timed_credits: 20, permanent_credits: 130 },
  }
  const from = table => ({
    filters: { table },
    select() { return this },
    eq(field, value) { this.filters[field] = value; return this },
    contains(field, value) { this.filters[field] = value; return this },
    order() { return this },
    limit() { return this },
    async maybeSingle() {
      reads.push(this.filters)
      return fault === table ? { error: { message: 'Internal DB detail' } } : { data: rows[table] }
    },
  })
  createAdminClient.mockReturnValue({ from, rpc })
  let handler
  vi.stubGlobal('Deno', { serve: callback => { handler = callback } })
  await import('./index.ts')
  const response = await handler(new Request('https://example.invalid/generation-status?' + query))
  return { status: response.status, body: await response.json(), rpc, reads }
}

describe('generation-status', () => {
  it.each([null, { metadata: {} }, { metadata: { replies: [null, '  '] } }])('ends polling when the completed reply is missing (%j)', async ledger => {
    const { status, body, rpc } = await poll({ ledger })
    expect(status).toBe(200)
    expect(body).toMatchObject({ request_id: 'original', status: 'failed', code: 'generation_result_unavailable' })
    expect(body.error).toMatch(/cannot be retrieved/i)
    expect(body.error).toMatch(/no additional credits/i)
    expect(body).not.toHaveProperty('refund_applied')
    expect(body).not.toHaveProperty('replies')
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each(['success', 'model_error'])('does not invent an outcome on %s ledger read errors', async state => {
    const { status, body, rpc } = await poll({ state, fault: 'credit_ledger' })
    expect(status).toBe(500)
    expect(body).not.toHaveProperty('status')
    expect(body).not.toHaveProperty('refund_applied')
    expect(JSON.stringify(body)).not.toContain('Internal DB detail')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('keeps polling a running event without reading its ledger', async () => {
    const { status, body, reads, rpc } = await poll({ state: 'running', query: 'idempotency_key=key' })
    expect(status).toBe(200)
    expect(body).toMatchObject({ status: 'running', idempotency_key: 'key' })
    expect(reads).toEqual([{ table: 'generation_events', user_id: 'owner', request_id: body.request_id }])
    expect(rpc).not.toHaveBeenCalled()
  })

  it('returns the saved reply and balance for the same user and request', async () => {
    const { status, body, reads, rpc } = await poll({ ledger: { metadata: { replies: [' Yes! '] } } })
    expect(status).toBe(200)
    expect(body).toMatchObject({ status: 'success', replies: ['Yes!'], language: 'en', remaining_credits: 150 })
    expect(reads[1]).toEqual({ table: 'credit_ledger', user_id: 'owner', reason: 'reply_generation', metadata: { request_id: 'original' } })
    expect(rpc.mock.calls).toEqual([['refresh_timed_credits', { p_user_id: 'owner' }]])
  })

  it('conceals historical provider errors while preserving verified refund status', async () => {
    const ledger = { id: 1, metadata: { error_code: 'model_error', error_message: 'Internal billing detail' } }
    const { body, rpc } = await poll({ state: 'model_error', ledger })
    expect(body).toMatchObject({ status: 'failed', code: 'model_error', refund_applied: true })
    expect(body.error).toMatch(/try again/i)
    expect(JSON.stringify(body)).not.toContain('Internal billing detail')
    expect(rpc).not.toHaveBeenCalled()
  })
})
