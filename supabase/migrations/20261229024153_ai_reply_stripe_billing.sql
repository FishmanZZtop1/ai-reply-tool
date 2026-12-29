begin;
set local lock_timeout = '4s';

-- Older installations predate the Creem schema. Keep original provider IDs and
-- all historical rows intact. Creem only owns rows with neither provider ID.
alter table public.user_subscriptions
    add column if not exists external_subscription_id text unique,
    add column if not exists lemon_subscription_id text;

-- Bring forward the three known pre-March prices without overwriting custom plans.
update public.plans p set price_usd = t.current_price, updated_at = now()
from (values
    ('credit_pack_starter', 1.99, 2.99),
    ('monthly_pro_auto', 29.80, 29.90),
    ('monthly_pro_once', 39.80, 39.90)
) t(code, old_price, current_price)
where p.plan_code = t.code and p.price_usd = t.old_price;

-- A checkout session (one-time) or invoice (recurring) can appear in multiple events.
create table public.stripe_payments (
    payment_id text primary key,
    event_id text not null unique,
    user_id uuid references auth.users(id) on delete set null,
    plan_code text not null references public.plans(plan_code),
    paid_at timestamptz not null
);
alter table public.stripe_payments enable row level security;
revoke all on public.stripe_payments from public, anon, authenticated;

-- Wallet reads and credit spending both refresh through this function. Keep legacy-only
-- wallets unchanged. For overlapping purchases choose lifetime or the latest paid end.
create or replace function public.refresh_timed_credits(p_user_id uuid)
returns public.wallets
language plpgsql
security definer
set search_path = public
as $$
declare
    v_wallet public.wallets;
    v_before public.wallets;
    v_best public.user_subscriptions;
    v_today date := (now() at time zone 'utc')::date;
    v_quota integer;
begin
    select * into v_wallet from public.wallets where user_id = p_user_id for update;
    if not found then
        raise exception 'WALLET_NOT_FOUND';
    end if;

    v_before := v_wallet;
    if exists (select from public.user_subscriptions where user_id = p_user_id
               and external_subscription_id like 'stripe:%') then
        update public.user_subscriptions set status = 'expired'
        where user_id = p_user_id and external_subscription_id like 'stripe:%'
            and status = 'active' and current_period_end <= now();

        select * into v_best from public.user_subscriptions
        where user_id = p_user_id and status in ('lifetime', 'active', 'trialing')
            and (current_period_end is null or current_period_end > now())
        order by (plan_code = 'lifetime_pro') desc, current_period_end desc nulls first
        limit 1;

        v_wallet.tier := case when v_best.plan_code = 'lifetime_pro' then 'elite'
            when v_best.id is not null then 'pro' else 'free' end;
        v_wallet.subscription_status := coalesce(v_best.status, 'expired');
        v_wallet.subscription_expires_at := v_best.current_period_end;
    end if;

    v_quota := public.get_daily_credit_quota(v_wallet.tier, v_wallet.subscription_status);
    if v_wallet.timed_credits_last_reset is distinct from v_today
       or v_wallet.daily_credit_quota is distinct from v_quota then
        v_wallet.timed_credits := v_quota;
    end if;

    v_wallet.daily_credit_quota := v_quota;
    v_wallet.timed_credits_last_reset := v_today;
    v_wallet.credits := v_wallet.permanent_credits + v_wallet.timed_credits;
    if v_wallet is distinct from v_before then
        update public.wallets
        set tier = v_wallet.tier,
            subscription_status = v_wallet.subscription_status,
            subscription_expires_at = v_wallet.subscription_expires_at,
            timed_credits = v_wallet.timed_credits,
            daily_credit_quota = v_quota,
            timed_credits_last_reset = v_today,
            credits = v_wallet.credits,
            updated_at = now()
        where user_id = p_user_id returning * into v_wallet;
    end if;
    return v_wallet;
end;
$$;

create or replace function public.fulfill_stripe_payment(
    p_event_id text, p_payment_id text, p_user_id uuid, p_plan_code text, p_amount_cents integer,
    p_paid_at timestamptz, p_subscription_id text, p_period_end timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_plan public.plans;
    v_end timestamptz;
begin
    select * into strict v_plan from public.plans
    where plan_code = p_plan_code and price_usd * 100 = p_amount_cents;

    -- The deduplication marker rolls back with every failed write. Serialize concurrent
    -- grants for the same wallet, including distinct events arriving out of order.
    insert into public.stripe_payments(payment_id, event_id, user_id, plan_code, paid_at)
    values (p_payment_id, p_event_id, p_user_id, p_plan_code, p_paid_at)
    on conflict do nothing;
    if not found then return; end if;
    perform 1 from public.wallets where user_id = p_user_id for update;
    if not found then raise exception 'WALLET_NOT_FOUND'; end if;

    if p_plan_code = 'credit_pack_starter' then
        perform public.add_credits(p_user_id, v_plan.credits_delta, 'stripe_checkout_completed',
            jsonb_build_object('event_id', p_event_id, 'payment_id', p_payment_id, 'plan_code', p_plan_code));
    else
        if p_plan_code = 'monthly_pro_auto' and p_subscription_id is not null and p_period_end is not null then
            v_end := p_period_end;
        elsif p_plan_code = 'monthly_pro_once' then
            v_end := p_paid_at + interval '1 month';
        elsif p_plan_code <> 'lifetime_pro' then
            raise exception 'INVALID_STRIPE_PLAN';
        end if;

        insert into public.user_subscriptions(user_id, plan_code, external_subscription_id, status, current_period_end)
        values (p_user_id, p_plan_code, 'stripe:' || coalesce(p_subscription_id, p_payment_id),
            case when p_plan_code = 'lifetime_pro' then 'lifetime' else 'active' end, v_end)
        on conflict (external_subscription_id) do update
        set status = excluded.status,
            current_period_end = greatest(user_subscriptions.current_period_end, excluded.current_period_end)
        where user_subscriptions.user_id = excluded.user_id and user_subscriptions.plan_code = excluded.plan_code;
        if not found then raise exception 'SUBSCRIPTION_OWNER_MISMATCH'; end if;

        perform public.refresh_timed_credits(p_user_id);
    end if;

    update public.marketing_contacts set paid_at = greatest(paid_at, p_paid_at) where user_id = p_user_id;
end;
$$;

revoke execute on function public.fulfill_stripe_payment(text, text, uuid, text, integer, timestamptz, text, timestamptz)
    from public, anon, authenticated;
grant execute on function public.fulfill_stripe_payment(text, text, uuid, text, integer, timestamptz, text, timestamptz)
    to service_role;

-- The existing permanent-credit writer is used only by the service and definer functions.
revoke execute on function public.add_credits(uuid, integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.add_credits(uuid, integer, text, jsonb) to service_role;

-- These SECURITY DEFINER writers accept a user or rate key supplied by the server.
revoke execute on function public.consume_credits(uuid, integer, text, jsonb),
    public.refresh_timed_credits(uuid), public.redeem_invite_code(uuid, text),
    public.enforce_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_credits(uuid, integer, text, jsonb),
    public.refresh_timed_credits(uuid), public.redeem_invite_code(uuid, text),
    public.enforce_rate_limit(text, integer, integer) to service_role;

commit;
