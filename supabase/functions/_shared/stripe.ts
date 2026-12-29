export const stripeApp = 'aireplytool'
const plans = {
  credit_pack_starter: { cents: 299, mode: 'payment' },
  monthly_pro_auto: { cents: 2990, mode: 'subscription' },
  monthly_pro_once: { cents: 3990, mode: 'payment' },
  lifetime_pro: { cents: 18800, mode: 'payment' },
} as const

export function stripePlan(code: unknown) {
  if (typeof code !== 'string' || !Object.hasOwn(plans, code)) return null
  const priceId = Deno.env.get(`STRIPE_PRICE_ID_${code.toUpperCase()}`)
  if (!priceId || !/^price_[a-zA-Z0-9]+$/.test(priceId)) {
    throw new Error('missing_price')
  }
  return { code, priceId, ...plans[code as keyof typeof plans] }
}

type CheckoutTotals = {
  amount_subtotal: number
  amount_total: number
  total_details?: { amount_tax: number, amount_discount: number, amount_shipping: number | null }
}

export function validCheckoutTotals(session: CheckoutTotals, cents: number) {
  const details = session.total_details
  return session.amount_subtotal === cents && details?.amount_discount === 0
    && (details.amount_shipping == null || details.amount_shipping === 0)
    && Number.isSafeInteger(details.amount_tax) && details.amount_tax >= 0
    && session.amount_total === cents + details.amount_tax
}

export function stripeSigningSecret() {
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
  if (!secret?.startsWith('whsec_')) throw new Error('missing_stripe_config')
  return secret
}

export function stripeConfig() {
  const key = Deno.env.get('STRIPE_SECRET_KEY')
  if (!key || !/^[sr]k_(live|test)_/.test(key)) throw new Error('missing_stripe_config')
  return { key, webhookSecret: stripeSigningSecret(), live: key.includes('_live_') }
}

export async function stripeRequest(key: string, path: string, body?: URLSearchParams) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${key}`,
      'Stripe-Version': '2026-12-16.endive',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    body,
  })
  if (!response.ok) throw new Error('stripe_request_failed')
  return response.json()
}

// Only server-verified, fixed-price Payment Links can be used without a REST key.
// Missing or malformed configuration must never produce an unbound checkout URL.
export function paymentLink(plan: NonNullable<ReturnType<typeof stripePlan>>) {
  const config = Deno.env.get('STRIPE_PAYMENT_LINKS')
  if (!config) return null
  stripeSigningSecret()
  const link = JSON.parse(config)[plan.code]
  if (!link || !/^plink_[A-Za-z0-9]+$/.test(link.id) || link.priceId !== plan.priceId
    || !/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/.test(link.url)) {
    throw new Error('invalid_payment_link')
  }
  return { id: String(link.id), url: String(link.url) }
}
