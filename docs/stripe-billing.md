# Stripe billing

New orders use hosted Stripe Checkout. Existing Creem subscribers continue to renew through Creem. Changing the checkout provider does not migrate their contracts or cancel them.

## Configure a single Stripe account and mode

Pair a dedicated Stripe sandbox with a separate Supabase test project. Configure the following as **server-side Edge Function secrets**. Never expose them through Vite settings, browser code, logs or source control.

- The production configuration uses fixed Payment Links. Use the REST session option only for a separate deployment without STRIPE_PAYMENT_LINKS. That option uses a restricted `STRIPE_SECRET_KEY` with Checkout Sessions write/read (including line items), Prices read and Subscriptions read. The app makes no direct calls to the Tax Settings, Registrations or Tax Calculations APIs. Keep account administration credentials separate.
- `STRIPE_WEBHOOK_SECRET` is the signing secret for this environment's snapshot event destination.
- `APP_BASE_URL` is the site's origin. It defaults to `https://aireplytool.com`.
- Each Price ID below must belong to that account and mode. Use active, fixed, per-unit USD prices, quantity one, each with explicit `tax_behavior=exclusive`. Use a standard licensed subscription for the monthly renewal.

| Supabase secret | Plan code | Before tax | Entitlement |
| --- | --- | --- | --- |
| `STRIPE_PRICE_ID_CREDIT_PACK_STARTER` | `credit_pack_starter` | $9.99 once | 2,000 permanent credits |
| `STRIPE_PRICE_ID_MONTHLY_PRO_AUTO` | `monthly_pro_auto` | $29.90 monthly | 2,000 daily credits through the paid period |
| `STRIPE_PRICE_ID_MONTHLY_PRO_ONCE` | `monthly_pro_once` | $39.90 once | 2,000 daily credits for one calendar month |
| `STRIPE_PRICE_ID_LIFETIME_PRO` | `lifetime_pro` | $188.00 once | 5,000 daily credits for life |

## Stripe Tax

Stripe adds applicable tax to the listed price at checkout and on renewals. The API enables automatic tax for every new Checkout Session and lets Stripe collect the location information it needs. The server rejects inclusive and unspecified prices, discounts, shipping and totals that differ from the base amount plus verified tax. Credits and memberships use the original pre-tax price.

Before launch, check [Tax Settings](https://docs.stripe.com/tax/set-up) for an active business origin and check the [product classifications](https://docs.stripe.com/tax/products-prices-tax-codes-tax-behavior) with the seller. Verify active [registrations](https://docs.stripe.com/tax/registering) for applicable jurisdictions separately in sandbox and live mode. Automatic tax alone does not collect tax where there is no active registration. Do not create or expire registrations as part of a code deployment.

[Verify the tax result](https://docs.stripe.com/tax/testing) with an appropriate sandbox address and the actual product tax code. Inspect `taxability_reason` on the tax breakdown. Check the product classification and applicable registrations for `not_collecting`. Zero tax may be correct for exempt purchases. For a live-mode check, use an invoice preview with the actual price, automatic tax enabled and a representative address. Monitor invoice finalization failures for missing or invalid tax location information.

## Prepare the destination before opening checkout

1. Apply the three December migrations, in filename order. The original database already has these changes under the matching management API versions. Do not replay earlier migrations over the original database. Deploy the updated Creem callback for legacy checkouts. Preserve previous provider contracts.
2. Select the account snapshot destination `https://<project-ref>.supabase.co/functions/v1/stripe-webhook` with version `2026-09-30.endive`. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `customer.subscription.created` and `customer.subscription.updated`.
3. For each fixed Payment Link verify the exact live Price, quantity one, no adjustable quantity or discounts, automatic tax and the return URL `https://aireplytool.com/?checkout=success`. Put `app=aireplytool`, `source=payment_link`, `plan_code` and `price_id` on the link, and also on subscription_data.metadata for the monthly subscription. Store the four mappings in `STRIPE_PAYMENT_LINKS` as JSON keyed by plan code. Each value needs `id` (plink identifier), `url` (buy.stripe.com) and `priceId` matching the separate price setting. This mode uses the endpoint signing secret, no Stripe account API key. It accepts live events only.
4. Deploy stripe-webhook before create-checkout. A logged-in request binds an opaque order reference to the user and plan. Never distribute bare links or share a generated checkout URL. A missing or invalid reference cannot be fulfilled automatically and requires reconciliation. Deactivating or editing a link in Stripe requires a configuration review. Do not replace mappings while payments are outstanding.
5. Run the generation settlement and Stripe SQL tests only in a disposable database without signup integrations. Exercise hosted checkout separately. Keep test credentials and live credentials isolated.

## Verify fulfillment

- Run `npm run test -- supabase/functions/stripe-webhook/index.test.js` for isolated handler tests. Run `supabase/tests/stripe_billing.sql` in a disposable migrated PostgreSQL database with signup integrations disabled. It rolls back its fixtures.
- In a sandbox, check that the four hosted subtotals and billing cycles match the table. Compare the final total with the subtotal plus Stripe's calculated tax. Cancel checkout and verify no wallet grant. Successful redirects alone never grant access.
- Complete a sandbox payment for each plan. Verify one row per Checkout Session or paid invoice in `stripe_payments`. Resend the event and confirm balances are unchanged. A failed database transaction must be retried by Stripe.
- Verify subscription renewals through `invoice.paid`. In link mode, a signed checkout binds the subscription to a server-issued order. A paid invoice and an active subscription snapshot must agree on the customer, invoice ID, price and period end. All three can arrive in any order. Monitor unmatched cycles and callback failures. The optional REST mode verifies line items or the current subscription directly. A cancelled or unpaid renewal never extends access. Previously paid access lasts until its recorded end. Wallet access and spending refresh expiry, preserving lifetime and overlapping paid periods.
- Monitor unsuccessful deliveries and reconcile paid orders before changing any mapping. Failed or cancelled renewals currently lapse at the paid-through deadline. Charge disputes, refunds, fraud alerts and migration of existing contracts require separate handling before a full production rollout.

## Reconciliation

The app blocks overlapping monthly membership checkouts and duplicate lifetime membership purchases before issuing a fresh link. Stripe links remain reusable. The purchase is for the initiating account. A shared URL or a second checkout tab may outlive a login change. The payment page warns the buyer. For a paid session with an absent or invalid reference, reconcile the payment with the account owner before any manual credit or refund.

Use the server-side query below to find paid invoices without an entitlement. Inspect the corresponding Checkout, subscription and invoice deliveries in the Stripe Dashboard and resend missing events for verified orders. Do not credit from a return URL.

```sql
select c.invoice_id, c.subscription_id, c.paid_at,
       s.reference_id is not null as has_checkout, c.active_seen
from public.stripe_link_cycles c
join public.stripe_link_subscriptions s using (subscription_id)
left join public.stripe_payments p on p.payment_id = c.invoice_id
where c.paid_at < now() - interval '15 minutes'
  and c.period_end > now() and p.payment_id is null;
```

The website sends `expected_pack_cents: 999` for the Welcome Pack. A stale or missing quote must return 409 before an order is created. Roll out the matching Stripe Price and Payment Link together with the database migration and both billing functions. Reconcile old sessions before retiring the previous link.
