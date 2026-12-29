import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { createAdminClient, requireUser } = vi.hoisted(() => ({
  createAdminClient: vi.fn(), requireUser: vi.fn(),
}))
vi.mock('../_shared/supabase.ts', () => ({ createAdminClient }))
vi.mock('../_shared/auth.ts', () => ({ requireUser }))

const plans = [
  ['credit_pack_starter', 'price_pack', 999],
  ['monthly_pro_once', 'price_pass', 3990],
  ['lifetime_pro', 'price_lifetime', 18800],
  ['monthly_pro_auto', 'price_monthly', 2990],
]
const user = { id: 'buyer', email: 'buyer@example.invalid' }
const now = Math.floor(Date.now() / 1000)
const end = now + 28 * 86400
const secret = 'whsec_fixture'
const automaticTax = { enabled: true, status: 'complete' }
const awaitingAddress = { enabled: true, status: 'requires_location_inputs' }
function totals(cents, tax = 0) {
  return {
    amount_subtotal: cents,
    amount_total: cents + tax,
    total_details: { amount_tax: tax, amount_shipping: null, amount_discount: 0 },
  }
}
function price(id, unit_amount) {
  return { id, unit_amount, tax_behavior: 'exclusive' }
}
let handler, env, rpc, stripe, planRow

beforeEach(() => {
  env = {
    STRIPE_SECRET_KEY: ['sk', 'test', 'fixture'].join('_'),
    STRIPE_WEBHOOK_SECRET: secret,
    ...Object.fromEntries(plans.map(([code, id]) => ['STRIPE_PRICE_ID_' + code.toUpperCase(), id])),
  }
  vi.stubGlobal('Deno', {
    env: { get: name => env[name] },
    serve: fn => { handler = fn },
  })
  requireUser.mockResolvedValue(user)
  rpc = vi.fn(async () => ({ data: true }))
  planRow = { price_usd: 9.99 }
  const from = () => ({
    select() { return this },
    eq() { return this },
    maybeSingle: async () => ({ data: planRow }),
  })
  createAdminClient.mockReturnValue({ rpc, from })
  stripe = vi.fn()
  vi.stubGlobal('fetch', stripe)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function checkout(code = plans[0][0], expected = 999) {
  await import('../create-checkout/index.ts')
  return handler(new Request('https://example.invalid/create-checkout', {
    method: 'POST', body: JSON.stringify({ plan_code: code, expected_pack_cents: expected, price_id: 'fake', user_id: 'other', amount: 1 }),
  }))
}

describe('hosted checkout with an isolated Stripe API substitute', () => {
  it.each([null, 299, '999'])('blocks stale Welcome Pack quotes before checkout (%s)', async expected => {
    expect((await checkout('credit_pack_starter', expected)).status).toBe(409)
    expect(stripe).not.toHaveBeenCalled()
  })

  it.each(plans)('binds %s to the correct account price, email and mode', async (code, id, cents) => {
    const monthly = code === 'monthly_pro_auto'
    planRow.price_usd = cents / 100
    const url = 'https://checkout.stripe.com/c/pay/fixture'
    stripe.mockResolvedValueOnce(Response.json({
      active: true, ...price(id, cents), currency: 'usd', livemode: false,
      type: monthly ? 'recurring' : 'one_time',
      recurring: monthly ? { interval: 'month', interval_count: 1, usage_type: 'licensed' } : null,
    })).mockResolvedValueOnce(Response.json({
      ...totals(cents), automatic_tax: awaitingAddress, status: 'open', mode: monthly ? 'subscription' : 'payment',
      currency: 'usd', livemode: false, url,
    }))
    expect(await (await checkout(code)).json()).toEqual({ checkout_url: url })
    expect(stripe.mock.calls[0][0]).toBe('https://api.stripe.com/v1/prices/' + id)
    const [path, options] = stripe.mock.calls[1]
    expect(path).toBe('https://api.stripe.com/v1/checkout/sessions')
    const form = Object.fromEntries(options.body)
    expect(form).toMatchObject({
      'line_items[0][price]': id, 'line_items[0][quantity]': '1',
      'automatic_tax[enabled]': 'true', allow_promotion_codes: 'false',
      mode: monthly ? 'subscription' : 'payment',
      'metadata[app]': 'aireplytool', 'metadata[user_id]': user.id, 'metadata[plan_code]': code,
      customer_email: user.email, client_reference_id: user.id,
      cancel_url: 'https://aireplytool.com/?checkout=cancel',
    })
    expect(form['subscription_data[metadata][user_id]']).toBe(monthly ? user.id : undefined)
  })

  it.each([
    ['auth', 401], ['missing key', 503], ['missing webhook', 503], ['disabled', 400],
    ['unknown', 400], ['rate limit', 429], ['price mismatch', 503],
  ])('fails closed before provider calls for %s', async (scenario, status) => {
    if (scenario === 'auth') requireUser.mockRejectedValueOnce(new Error('unauthorized'))
    if (scenario === 'missing key') delete env.STRIPE_SECRET_KEY
    if (scenario === 'missing webhook') delete env.STRIPE_WEBHOOK_SECRET
    if (scenario === 'disabled') planRow = null
    if (scenario === 'rate limit') rpc.mockResolvedValueOnce({ data: false })
    if (scenario === 'price mismatch') planRow.price_usd = 10
    expect((await checkout(scenario === 'unknown' ? 'constructor' : undefined)).status).toBe(status)
    expect(stripe).not.toHaveBeenCalled()
  })

  it.each([
    [{ ...totals(999, 20) }, 200],
    [{ ...totals(999, 20), amount_total: 1020 }, 503],
    [{ ...totals(999), automatic_tax: { enabled: false } }, 503],
    [{ ...totals(999), automatic_tax: { enabled: true, status: 'failed' } }, 503],
    [{ ...totals(999), status: 'expired' }, 503],
    [{ ...totals(999), mode: 'subscription' }, 503],
    [{ ...totals(999), url: 'https://checkout.stripe.com.example.invalid' }, 503],
    [{ ...totals(999), automatic_tax: { enabled: true, status: null } }, 200],
    [{ amount_subtotal: 999, amount_total: null, total_details: null, automatic_tax: awaitingAddress }, 200],
    [{ amount_subtotal: 999, amount_total: 999, total_details: null, automatic_tax: awaitingAddress }, 200],
    [{ amount_subtotal: 298, amount_total: null, total_details: null, automatic_tax: awaitingAddress }, 503],
    [{ amount_subtotal: 999, amount_total: 1010, total_details: null, automatic_tax: awaitingAddress }, 503],
    [{ amount_subtotal: 999, amount_total: 999, total_details: null }, 503],
    [{ ...totals(999), automatic_tax: awaitingAddress, total_details: { amount_tax: 0, amount_discount: 10 } }, 503],
  ])('checks Stripe’s proposed subtotal and calculated tax before redirect %j', async (overrides, status) => {
    stripe.mockResolvedValueOnce(Response.json({
      active: true, ...price('price_pack', 999), currency: 'usd', livemode: false, type: 'one_time',
    })).mockResolvedValueOnce(Response.json({
      automatic_tax: automaticTax, status: 'open', mode: 'payment', currency: 'usd', livemode: false, url: 'https://checkout.stripe.com/c/pay/fixture',
      ...overrides,
    }))
    expect((await checkout()).status).toBe(status)
  })

  it.each([
    { tax_behavior: 'inclusive' }, { tax_behavior: 'unspecified' }, { currency: 'eur' },
    { livemode: true }, { unit_amount: 300 }, { type: 'recurring' }, { active: false },
  ])(
    'refuses a mismatched Stripe price %j', async overrides => {
      stripe.mockResolvedValueOnce(Response.json({
        active: true, ...price('price_pack', 999), currency: 'usd', livemode: false, type: 'one_time', ...overrides,
      }))
      expect((await checkout()).status).toBe(503)
      expect(stripe).toHaveBeenCalledTimes(1)
    })
})

function metadata([plan_code, price_id]) {
  return { app: 'aireplytool', user_id: user.id, plan_code, price_id }
}

function session(plan = plans[0]) {
  return {
    id: 'cs_test_fixture', mode: 'payment', client_reference_id: user.id, currency: 'usd',
    ...totals(plan[2]), automatic_tax: automaticTax, metadata: metadata(plan), status: 'complete', payment_status: 'paid', livemode: false,
  }
}

function invoice() {
  return {
    id: 'in_fixture', amount_paid: 2990, amount_shipping: 0, automatic_tax: automaticTax,
    subtotal: 2990, total: 2990, total_excluding_tax: 2990, total_taxes: [], status: 'paid', customer: 'cus_fixture', currency: 'usd', livemode: false,
    parent: { subscription_details: { metadata: metadata(plans[3]), subscription: 'sub_fixture' } },
    lines: { data: [{ pricing: { price_details: { price: 'price_monthly' } }, quantity: 1, period: { end } }] },
  }
}

async function webhook(object, type = 'checkout.session.completed', { timestamp = now, invalid, live = false } = {}) {
  await import('./index.ts')
  const body = JSON.stringify({ type, livemode: live, id: 'evt_fixture', created: now, data: { object } })
  const signature = createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex')
  return handler(new Request('https://example.invalid/stripe-webhook', {
    method: 'POST', body: invalid ? body + ' ' : body,
    headers: { 'stripe-signature': 't=' + timestamp + ',v1=' + '0'.repeat(64) + ',v1=' + signature },
  }))
}

describe('Stripe webhook with real HMAC and simulated provider and database', () => {
  it('isolates unrelated payments during key rotation and fails closed for this app', async () => {
    delete env.STRIPE_SECRET_KEY
    expect((await webhook(session(), undefined, { invalid: true })).status).toBe(400)
    expect((await webhook({ ...session(), metadata: { app: 'other' } })).status).toBe(200)
    expect((await webhook(session())).status).toBe(500)
    expect(stripe).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each(plans.slice(0, 3))('credits paid %s only for the correct account and buyer', async (code, id, cents) => {
    stripe.mockResolvedValueOnce(Response.json({ data: [{ quantity: 1, price: price(id, cents) }] }))
    const response = await webhook(session([code, id, cents]), 'checkout.session.async_payment_succeeded')
    expect(response.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('fulfill_stripe_payment', expect.objectContaining({
      p_user_id: user.id, p_payment_id: 'cs_test_fixture', p_amount_cents: cents, p_plan_code: code,
    }))
  })

  it.each([{ timestamp: now - 350 }, { invalid: true }, { timestamp: now + 350 }])(
    'rejects invalid or stale signatures %j', async options => {
      expect((await webhook(session(), undefined, options)).status).toBe(400)
      expect(stripe).not.toHaveBeenCalled()
      expect(rpc).not.toHaveBeenCalled()
    })

  it.each([
    [{ payment_status: 'unpaid' }], [{ metadata: { app: 'other' } }], [{ mode: 'subscription' }],
    [{}, 'invoice.payment_failed'], [{}, 'customer.subscription.deleted'], [{}, undefined, { live: true }],
  ])('never grants or revokes for ignored events %j %s', async (overrides, type, options) => {
    expect((await webhook({ ...session(), ...overrides }, type, options)).status).toBe(200)
    expect(stripe).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('credits the original plan amount when Stripe adds exclusive tax to a one-time payment', async () => {
    stripe.mockResolvedValueOnce(Response.json({ data: [{ quantity: 1, price: price('price_pack', 999) }] }))
    const response = await webhook({ ...session(), ...totals(999, 23) })
    expect(response.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('fulfill_stripe_payment', expect.objectContaining({ p_amount_cents: 999 }))
  })

  it.each([
    { amount_subtotal: 298 }, { automatic_tax: { enabled: false } },
    { total_details: null }, { amount_total: null, total_details: null, automatic_tax: awaitingAddress },
    { automatic_tax: { enabled: true, status: 'requires_location_inputs' } },
    { ...totals(999, 10), amount_total: 1011 },
    { ...totals(999, -1) },
    { total_details: { amount_discount: 5, amount_shipping: 5, amount_tax: 0 } },
    { total_details: { amount_discount: 0, amount_shipping: 5, amount_tax: 0 } },
    { amount_total: 1 }, { currency: 'gbp' }, { client_reference_id: 'other' }])(
    'fails closed for a paid but mismatched session %j', async overrides => {
      expect((await webhook({ ...session(), ...overrides })).status).toBe(500)
      expect(rpc).not.toHaveBeenCalled()
    })

  it('returns an error for a price belonging to another product and allows failed DB calls to retry', async () => {
    stripe.mockResolvedValueOnce(Response.json({ data: [{ quantity: 1, price: { id: 'price_other' } }] }))
    expect((await webhook(session())).status).toBe(500)
    expect(rpc).not.toHaveBeenCalled()
    stripe.mockResolvedValueOnce(Response.json({ data: [{ quantity: 1, price: price('price_pack', 999) }] }))
    rpc.mockResolvedValueOnce({ error: { message: 'private error details' } })
    const response = await webhook(session())
    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain('private')
  })

  it.each([
    { subtotal: 2989 }, { total_excluding_tax: 2991 }, { amount_shipping: 1 },
    { total_discount_amounts: [{ amount: 100 }] }, { total_pretax_credit_amounts: [{ amount: 1 }] },
    { automatic_tax: { enabled: true, status: 'failed' } },
    { total: 3000, amount_paid: 3000, total_taxes: [] },
    { total: 3000, amount_paid: 2990, total_taxes: [{ tax_behavior: 'exclusive', amount: 10 }] },
    { total: 3000, amount_paid: 3000, total_taxes: [{ tax_behavior: 'inclusive', amount: 10 }] },
  ])('rejects inconsistent subscription totals %j', async overrides => {
    expect((await webhook({ ...invoice(), ...overrides }, 'invoice.paid')).status).toBe(500)
    expect(stripe).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('renews only the pre-tax entitlement when multiple exclusive taxes apply', async () => {
    stripe.mockResolvedValueOnce(Response.json({
      id: 'sub_fixture', customer: 'cus_fixture', status: 'active', metadata: metadata(plans[3]), livemode: false,
      items: { data: [{ price: price('price_monthly', 2990), current_period_end: end }] },
    }))
    const response = await webhook({
      ...invoice(), total: 3290, amount_paid: 3290,
      total_taxes: [{ tax_behavior: 'exclusive', amount: 200 }, { tax_behavior: 'exclusive', amount: 100 }],
    }, 'invoice.paid')
    expect(response.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('fulfill_stripe_payment', expect.objectContaining({ p_amount_cents: 2990 }))
  })

  it.each(['active', 'past_due', 'canceled'])('confirms %s subscription status before renewal', async status => {
    stripe.mockResolvedValueOnce(Response.json({
      id: 'sub_fixture', customer: 'cus_fixture', status, metadata: metadata(plans[3]), livemode: false,
      items: { data: [{ price: price('price_monthly', 2990), current_period_end: end }] },
    }))
    const response = await webhook(invoice(), 'invoice.paid')
    if (status !== 'active') {
      expect(response.status).toBe(500)
      expect(rpc).not.toHaveBeenCalled()
      return
    }
    expect(response.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('fulfill_stripe_payment', expect.objectContaining({
      p_payment_id: 'in_fixture', p_subscription_id: 'sub_fixture', p_period_end: new Date(end * 1000).toISOString(),
    }))
  })
})

vi.mock('https://esm.sh/@supabase/supabase-js@2.57.4', () => ({
  createClient: (url, key, options) => ({ url, key, options }),
}))

describe('shared Supabase credential selection', () => {
  it('fails on startup with missing server configuration', async () => {
    await expect(vi.importActual('../_shared/supabase.ts')).rejects.toThrow('Missing SUPABASE_URL')
  })

  it('keeps the service credential separate from the caller session', async () => {
    Object.assign(env, {
      SUPABASE_URL: 'https://example.invalid', SUPABASE_SERVICE_ROLE_KEY: 'admin', SUPABASE_ANON_KEY: 'anon',
    })
    const { createUserClient, createAdminClient } = await vi.importActual('../_shared/supabase.ts')
    const request = new Request(env.SUPABASE_URL, { headers: { Authorization: 'Bearer fixture' } })
    expect(createUserClient(request)).toMatchObject({
      key: 'anon', options: { global: { headers: { Authorization: 'Bearer fixture' } } },
    })
    expect(createAdminClient().key).toBe('admin')
    expect(createAdminClient().options.global).toBeUndefined()
  })
})

describe('server-bound live payment links', () => {
  const ref = '48f54074-afad-4254-8724-5a50eb65d44e'
  const live = { live: true }
  const link = { id: 'plink_example', url: 'https://buy.stripe.com/Example' }
  const meta = ([plan_code, price_id]) => ({ app: 'aireplytool', source: 'payment_link', plan_code, price_id })
  const order = (plan = plans[0]) => ({
    ...session(plan), metadata: meta(plan), client_reference_id: ref, livemode: true, id: 'cs_live_fixture',
    payment_link: link.id, mode: plan === plans[3] ? 'subscription' : 'payment',
    customer: 'cus_fixture', subscription: 'sub_fixture',
  })
  beforeEach(() => {
    delete env.STRIPE_SECRET_KEY
    env.STRIPE_PAYMENT_LINKS = JSON.stringify(Object.fromEntries(plans.map(([code, priceId]) => [code, { ...link, priceId }])))
  })

  it.each([[3, 'pro'], [1, 'pro'], [2, 'elite'], [1, 'elite']])('prevents plan %i overlapping %s access', async (i, tier) => {
    planRow.price_usd = plans[i][2] / 100
    rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({ data: { tier } })
    expect((await checkout(plans[i][0])).status).toBe(409)
  })

  it('requests redelivery for lost app metadata on known payment links only', async () => {
    expect((await webhook({ ...order(), metadata: {} }, undefined, live)).status).toBe(500)
    expect((await webhook({ ...order(), payment_link: 'plink_other', metadata: {} }, undefined, live)).status).toBe(200)
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each(plans)('issues a random database reference for %s without disclosing identity', async (code, id, cents) => {
    planRow.price_usd = cents / 100
    rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({ data: { tier: 'free' } })
    const client = createAdminClient()
    const insert = vi.fn(() => ({ select: () => ({ single: async () => ({ data: { id: ref } }) }) }))
    createAdminClient.mockReturnValue({ rpc, from: t => t === 'stripe_checkout_refs' ? { insert } : client.from(t) })
    const response = await checkout(code)
    expect(await response.json()).toEqual({ checkout_url: link.url + '?client_reference_id=' + ref })
    expect(insert).toHaveBeenCalledWith({ user_id: user.id, plan_code: code })
    expect(stripe).not.toHaveBeenCalled()
  })

  it.each([{ id: 'bad' }, { priceId: 'wrong' }, { url: 'https://buy.stripe.com.bad.example/Example' }])(
    'rejects malformed link settings %j', async changes => {
      env.STRIPE_PAYMENT_LINKS = JSON.stringify({ credit_pack_starter: { ...link, priceId: 'price_pack', ...changes } })
      expect((await checkout()).status).toBe(503)
    })
  it.each(plans.slice(0, 3))('binds paid %s to its own reference', async (code, id, cents) => {
    expect((await webhook(order([code, id, cents]), undefined, live)).status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('record_stripe_link_event', expect.objectContaining({
      p_kind: 'payment', p_reference: ref, p_plan: code, p_cents: cents,
    }))
  })
  it.each([{ payment_link: 'plink_else' }, { client_reference_id: null }, { amount_total: 1 },
    { automatic_tax: { enabled: false } }, { currency: 'eur' }, { mode: 'subscription' }])(
    'rejects mismatches %j', async changes => {
      expect((await webhook({ ...order(), ...changes }, undefined, live)).status).toBe(500)
      expect(rpc).not.toHaveBeenCalled()
    })
  it('does not grant access on unpaid, sandbox, or invalid signature events', async () => {
    expect((await webhook({ ...order(), payment_status: 'unpaid' }, undefined, live)).status).toBe(200)
    expect((await webhook(order())).status).toBe(200)
    expect((await webhook(order(), undefined, { ...live, invalid: true })).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('matches the three signed sources on subscription, invoice and customer', async () => {
    const sub = {
      id: 'sub_fixture', customer: 'cus_fixture', currency: 'usd', status: 'active', livemode: true,
      latest_invoice: 'in_fixture', metadata: meta(plans[3]),
      items: { data: [{ price: { ...price('price_monthly', 2990), currency: 'usd',
        recurring: { interval: 'month', interval_count: 1 } }, current_period_end: end, quantity: 1 }] },
    }
    const bill = invoice()
    bill.livemode = true
    bill.parent.subscription_details.metadata = sub.metadata
    expect((await webhook(bill, 'invoice.paid', live)).status).toBe(200)
    expect((await webhook(sub, 'customer.subscription.created', live)).status).toBe(200)
    expect((await webhook(order(plans[3]), undefined, live)).status).toBe(200)
    expect(rpc.mock.calls.map(c => c[1].p_kind)).toEqual(['invoice', 'active', 'bind'])
    for (const [, args] of rpc.mock.calls) {
      expect(args).toMatchObject({ p_customer: 'cus_fixture', p_subscription: 'sub_fixture', p_plan: 'monthly_pro_auto' })
    }
    rpc.mockClear()
    expect((await webhook({ ...bill, amount_paid: 5 }, 'invoice.paid', live)).status).toBe(500)
    expect((await webhook({ ...sub, status: 'past_due' }, 'customer.subscription.updated', live)).status).toBe(200)
    expect(rpc).not.toHaveBeenCalled()
  })
})
