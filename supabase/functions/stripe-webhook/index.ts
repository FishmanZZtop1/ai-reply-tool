import { createAdminClient } from '../_shared/supabase.ts'
import { errorResponse, jsonResponse } from '../_shared/http.ts'
import { paymentLink, stripeApp, stripeConfig, stripeSigningSecret, stripePlan, stripeRequest, validCheckoutTotals } from '../_shared/stripe.ts'

async function validSignature(raw: string, header: string, secret: string) {
  const parts = header.split(',').map(part => part.trim())
  const timestamp = parts.find(part => /^t=\d+$/.test(part))?.slice(2)
  if (!timestamp || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false

  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  const payload = encoder.encode(`${timestamp}.${raw}`)
  for (const part of parts) {
    if (!/^v1=[a-f0-9]{64}$/.test(part)) continue
    const signature = Uint8Array.from(part.slice(3).match(/../g)!, hex => parseInt(hex, 16))
    if (await crypto.subtle.verify('HMAC', key, signature, payload)) return true
  }
  return false
}

type InvoiceTotals = {
  subtotal: number
  total_excluding_tax: number | null
  total: number
  amount_paid: number
  amount_shipping: number
  total_taxes: { amount: number, tax_behavior: string }[] | null
  total_discount_amounts: unknown[] | null
  total_pretax_credit_amounts: unknown[] | null
}

function validInvoiceTotals(invoice: InvoiceTotals, cents: number) {
  if (invoice.subtotal !== cents || invoice.total_excluding_tax !== cents
    || invoice.amount_shipping !== 0 || invoice.total_discount_amounts?.length
    || invoice.total_pretax_credit_amounts?.length) return false

  let total = cents
  for (const tax of invoice.total_taxes ?? []) {
    if (tax.tax_behavior !== 'exclusive' || !Number.isSafeInteger(tax.amount) || tax.amount < 0) return false
    total += tax.amount
  }
  return invoice.total === total && invoice.amount_paid === total
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return errorResponse('Method not allowed.', 405, 'method_not_allowed')

  try {
    const webhookSecret = stripeSigningSecret()
    const raw = await request.text()
    if (!await validSignature(raw, request.headers.get('stripe-signature') || '', webhookSecret)) {
      return errorResponse('Invalid signature.', 400, 'invalid_signature')
    }

    const event = JSON.parse(raw)
    const invoice = event.type === 'invoice.paid'
    const checkout = event.type === 'checkout.session.completed'
      || event.type === 'checkout.session.async_payment_succeeded'
    const object = event.data?.object
    const details = object?.parent?.subscription_details
    const metadata = invoice ? details?.metadata : object?.metadata
    const ignored = () => jsonResponse({ ok: true, ignored: true })
    // Other products can share the account. Only paid invoices extend recurring access.
    const subscription = event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated'
    if ((!invoice && !checkout && !subscription) || event.account) return ignored()
    if (checkout && event.livemode && object?.payment_link && metadata?.app !== stripeApp) {
      const links: Record<string, { id: string }> = JSON.parse(Deno.env.get('STRIPE_PAYMENT_LINKS') || '{}')
      if (Object.values(links).some(link => link.id === object.payment_link)) throw new Error('missing_link_metadata')
    }
    if (metadata?.app !== stripeApp) return ignored()
    if (metadata.source === 'payment_link') {
      if (event.livemode !== true || object.livemode !== true) return ignored()
      const plan = stripePlan(metadata.plan_code)
      const link = plan && paymentLink(plan)
      if (!plan || !link || metadata.price_id !== plan.priceId || !event.id
        || !Number.isInteger(event.created) || object.currency !== 'usd') throw new Error('invalid_link')
      const recurring = plan.mode === 'subscription'
      let kind: 'payment' | 'bind' | 'invoice' | 'active'
      let subId = null, invoiceId = null, end = null
      if (checkout) {
        if (object.payment_status !== 'paid' && !recurring) return ignored()
        if (object.mode !== plan.mode || object.payment_link !== link.id || object.status !== 'complete'
          || !/^cs_live_[a-zA-Z0-9]+$/.test(object.id) || !/^[a-f0-9-]{36}$/.test(object.client_reference_id)
          || !object.automatic_tax?.enabled || object.automatic_tax.status !== 'complete'
          || !validCheckoutTotals(object, plan.cents)) throw new Error('invalid_session')
        kind = recurring ? 'bind' : 'payment'
        if (recurring) subId = object.subscription
      } else if (invoice) {
        const line = object.lines?.data?.[0]
        if (!recurring || object.status !== 'paid' || !object.automatic_tax?.enabled
          || object.automatic_tax.status !== 'complete' || !validInvoiceTotals(object, plan.cents)
          || object.lines?.has_more || object.lines?.data?.length !== 1 || line.quantity !== 1
          || line.pricing?.price_details?.price !== plan.priceId) throw new Error('invalid_invoice')
        kind = 'invoice'
        subId = details.subscription
        invoiceId = object.id
        end = line.period?.end
      } else {
        if (object.status !== 'active') return ignored()
        const item = object.items?.data?.[0]
        if (!recurring || object.items?.has_more || object.items?.data?.length !== 1
          || item.quantity !== 1 || item.price?.id !== plan.priceId || item.price.unit_amount !== plan.cents
          || item.price.tax_behavior !== 'exclusive' || item.price.currency !== 'usd'
          || item.price.recurring?.interval !== 'month' || item.price.recurring.interval_count !== 1) {
          throw new Error('invalid_subscription')
        }
        kind = 'active'
        subId = object.id
        invoiceId = object.latest_invoice
        end = item.current_period_end
      }
      if (recurring && (!/^sub_[a-zA-Z0-9]+$/.test(subId) || !/^cus_[a-zA-Z0-9]+$/.test(object.customer))) {
        throw new Error('invalid_binding')
      }
      if (!checkout) {
        if (!/^in_[a-zA-Z0-9]+$/.test(invoiceId) || !Number.isInteger(end)) throw new Error('invalid_period')
        if (end <= Date.now() / 1000) return ignored()
      }
      const { error } = await createAdminClient().rpc('record_stripe_link_event', {
        p_kind: kind, p_plan: plan.code, p_cents: plan.cents, p_event_id: event.id,
        p_created: new Date(event.created * 1000).toISOString(),
        p_reference: checkout ? object.client_reference_id : null, p_session: checkout ? object.id : null,
        p_customer: recurring ? object.customer : null, p_subscription: subId,
        p_invoice: invoiceId, p_end: end ? new Date(end * 1000).toISOString() : null,
      })
      if (error) throw error
      return jsonResponse({ ok: true })
    }
    if (subscription || (checkout && object.mode === 'subscription')) return ignored()
    if (checkout && object.payment_status !== 'paid') return ignored()

    const { key, live } = stripeConfig()
    if (event.livemode !== live) return ignored()
    const plan = stripePlan(metadata.plan_code)
    if (!plan || metadata.price_id !== plan.priceId || !metadata.user_id || !event.id
      || !Number.isInteger(event.created) || object.currency !== 'usd'
      || !object.automatic_tax?.enabled || object.automatic_tax.status !== 'complete'
      || object.livemode !== live) throw new Error('invalid_payment')

    let periodEnd = null
    if (invoice) {
      const line = object.lines?.data?.[0]
      if (plan.mode !== 'subscription' || object.status !== 'paid' || !/^in_[a-zA-Z0-9]+$/.test(object.id)
        || !/^sub_[a-zA-Z0-9]+$/.test(details.subscription) || !validInvoiceTotals(object, plan.cents)
        || object.lines?.has_more || object.lines?.data?.length !== 1 || line.quantity !== 1
        || line.pricing?.price_details?.price !== plan.priceId || !Number.isInteger(line.period?.end)) {
        throw new Error('invalid_invoice')
      }
      if (line.period.end <= Date.now() / 1000) return ignored()
      const sub = await stripeRequest(key, `subscriptions/${details.subscription}`)
      const item = sub.items?.data?.[0]
      if (sub.id !== details.subscription || sub.livemode !== live || sub.customer !== object.customer
        || sub.metadata?.app !== stripeApp || sub.metadata.user_id !== metadata.user_id
        || sub.metadata.plan_code !== plan.code || item?.price?.id !== plan.priceId
        || item.price.tax_behavior !== 'exclusive' || item.price.unit_amount !== plan.cents
        || item.current_period_end !== line.period.end || sub.status !== 'active') {
        throw new Error('subscription_unconfirmed')
      }
      periodEnd = new Date(line.period.end * 1000).toISOString()
    } else {
      if (plan.mode !== 'payment' || object.mode !== 'payment' || object.status !== 'complete'
        || !/^cs_[a-zA-Z0-9_]+$/.test(object.id) || object.client_reference_id !== metadata.user_id
        || !validCheckoutTotals(object, plan.cents)) throw new Error('invalid_session')

      const items = await stripeRequest(key, `checkout/sessions/${object.id}/line_items`)
      const line = items.data?.[0]
      if (items.has_more || items.data?.length !== 1 || line.quantity !== 1
        || line.price?.id !== plan.priceId || line.price.tax_behavior !== 'exclusive'
        || line.price.unit_amount !== plan.cents) throw new Error('invalid_items')
    }

    const { error } = await createAdminClient().rpc('fulfill_stripe_payment', {
      p_event_id: event.id,
      p_payment_id: object.id,
      p_user_id: metadata.user_id,
      p_plan_code: plan.code,
      p_amount_cents: plan.cents,
      p_paid_at: new Date(event.created * 1000).toISOString(),
      p_subscription_id: invoice ? details.subscription : null,
      p_period_end: periodEnd,
    })
    if (error) throw error
    return jsonResponse({ ok: true })
  } catch {
    // Never acknowledge a partially handled payment or expose provider/internal errors.
    return errorResponse('Payment could not be verified or applied.', 500, 'payment_unconfirmed')
  }
})
