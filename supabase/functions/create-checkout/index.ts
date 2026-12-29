import { corsHeaders } from '../_shared/cors.ts'
import { requireUser } from '../_shared/auth.ts'
import { createAdminClient } from '../_shared/supabase.ts'
import { errorResponse, jsonResponse, readJsonBody } from '../_shared/http.ts'
import { paymentLink, stripeApp, stripeConfig, stripePlan, stripeRequest, validCheckoutTotals } from '../_shared/stripe.ts'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return errorResponse('Method not allowed.', 405, 'method_not_allowed')
  }

  try {
    const user = await requireUser(request)
    const body = await readJsonBody<{ plan_code?: string, expected_pack_cents?: number }>(request)
    const plan = stripePlan(body?.plan_code)
    if (!plan) return errorResponse('Invalid plan code.', 400, 'invalid_plan')

    if (plan.code === 'credit_pack_starter' && body.expected_pack_cents !== plan.cents) {
      return errorResponse('The Welcome Pack price changed. Refresh the page to review it.', 409, 'price_changed')
    }

    const link = paymentLink(plan)
    const admin = createAdminClient()
    const { data: row, error } = await admin.from('plans')
      .select('price_usd')
      .eq('plan_code', plan.code)
      .eq('is_active', true)
      .maybeSingle()

    if (error) throw error
    if (!row) return errorResponse('Invalid plan code.', 400, 'invalid_plan')
    if (Number(row.price_usd) !== plan.cents / 100) throw new Error('plan_mismatch')

    const { data: allowed, error: limitError } = await admin.rpc('enforce_rate_limit', {
      p_rate_key: `checkout:${user.id}`, p_limit: 8, p_window_seconds: 60,
    })
    if (limitError) throw limitError
    if (!allowed) return errorResponse('Please retry in a minute.', 429, 'rate_limited')

    if (link) {
      if (plan.code !== 'credit_pack_starter') {
        const { data, error } = await admin.rpc('refresh_timed_credits', { p_user_id: user.id })
        const wallet = Array.isArray(data) ? data[0] : data
        if (error || !wallet?.tier) throw new Error('wallet_unavailable')
        const current = !wallet.subscription_expires_at || Date.parse(wallet.subscription_expires_at) > Date.now()
        if (wallet.tier === 'elite' || (wallet.tier === 'pro' && current && plan.code !== 'lifetime_pro')) {
          return errorResponse('This account already has Pro access. Check your plan before purchasing again.', 409, 'plan_overlap')
        }
      }
      const { data: order, error: orderError } = await admin.from('stripe_checkout_refs')
        .insert({ user_id: user.id, plan_code: plan.code }).select('id').single()
      if (orderError || !order?.id) throw new Error('order_failed')
      const url = new URL(link.url)
      url.searchParams.set('client_reference_id', order.id)
      return jsonResponse({ checkout_url: url.href })
    }

    const { key, live } = stripeConfig()
    const price = await stripeRequest(key, `prices/${plan.priceId}`)
    const validCycle = plan.mode === 'subscription'
      ? price.type === 'recurring' && price.recurring?.interval === 'month'
        && price.recurring.interval_count === 1 && price.recurring.usage_type === 'licensed'
      : price.type === 'one_time'
    if (!validCycle || !price.active || price.id !== plan.priceId || price.livemode !== live
      || price.tax_behavior !== 'exclusive' || price.currency !== 'usd' || price.unit_amount !== plan.cents || price.transform_quantity) {
      throw new Error('price_mismatch')
    }

    const app = new URL(Deno.env.get('APP_BASE_URL') || 'https://aireplytool.com')
    const params = new URLSearchParams({
      mode: plan.mode,
      integration_identifier: 'aireplytool-wjpldgdh',
      'automatic_tax[enabled]': 'true',
      allow_promotion_codes: 'false',
      'line_items[0][price]': plan.priceId,
      'line_items[0][quantity]': '1',
      'adaptive_pricing[enabled]': 'false',
      client_reference_id: user.id,
      success_url: `${app.origin}/?checkout=success`,
      cancel_url: `${app.origin}/?checkout=cancel`,
    })
    if (user.email) params.set('customer_email', user.email)
    const metadata = { app: stripeApp, user_id: user.id, plan_code: plan.code, price_id: plan.priceId }
    for (const [name, value] of Object.entries(metadata)) {
      params.set(`metadata[${name}]`, value)
      if (plan.mode === 'subscription') params.set(`subscription_data[metadata][${name}]`, value)
    }

    const session = await stripeRequest(key, 'checkout/sessions', params)
    const taxStatus = session.automatic_tax?.status
    // Hosted Checkout can still be waiting for an address. Never accept a mismatched
    // subtotal or an unexplained surcharge, and keep fulfillment checks strict.
    const waitingForAddress = taxStatus === 'requires_location_inputs' && session.total_details === null
      && session.amount_subtotal === plan.cents && (session.amount_total === null || session.amount_total === plan.cents)
    if (session.livemode !== live || session.status !== 'open' || session.mode !== plan.mode || session.currency !== 'usd'
      || !session.automatic_tax?.enabled || ![null, 'complete', 'requires_location_inputs'].includes(taxStatus)
      || (!waitingForAddress && !validCheckoutTotals(session, plan.cents))
      || new URL(session.url).origin !== 'https://checkout.stripe.com') {
      throw new Error('invalid_checkout')
    }
    return jsonResponse({ checkout_url: session.url })
  } catch (error) {
    if (error instanceof Error && error.message === 'unauthorized') {
      return errorResponse('Authentication required.', 401, 'auth_required')
    }
    if (error instanceof Error && error.message === 'invalid_json') {
      return errorResponse('Invalid JSON body.', 400, 'invalid_json')
    }
    return errorResponse('Checkout is temporarily unavailable. Please try again later.', 503, 'checkout_unavailable')
  }
})
