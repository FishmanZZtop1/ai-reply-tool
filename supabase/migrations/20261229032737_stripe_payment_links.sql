begin;
set local lock_timeout = '4s';

-- The browser carries only the random order reference, never a user ID or access token.
create table public.stripe_checkout_refs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    plan_code text not null references public.plans(plan_code),
    created_at timestamptz not null default now()
);
create index stripe_checkout_refs_user on public.stripe_checkout_refs(user_id);
create table public.stripe_link_subscriptions (
    subscription_id text primary key,
    customer_id text not null,
    reference_id uuid references public.stripe_checkout_refs(id) on delete set null
);
-- Signed subscription, Checkout and invoice events can arrive in any order.
-- Persist only the identifiers and dates needed for reconciliation.
create table public.stripe_link_cycles (
    subscription_id text references public.stripe_link_subscriptions(subscription_id),
    invoice_id text not null,
    period_end timestamptz not null,
    active_seen boolean not null default false,
    paid_event text unique,
    paid_at timestamptz,
    primary key (subscription_id, invoice_id)
);
alter table public.stripe_checkout_refs enable row level security;
alter table public.stripe_link_subscriptions enable row level security;
alter table public.stripe_link_cycles enable row level security;
revoke all on public.stripe_checkout_refs, public.stripe_link_subscriptions,
    public.stripe_link_cycles from public, anon, authenticated;
grant insert, select on public.stripe_checkout_refs to service_role;

create or replace function public.record_stripe_link_event(
    p_kind text, p_plan text, p_cents integer, p_event_id text, p_created timestamptz,
    p_reference uuid, p_session text, p_customer text, p_subscription text,
    p_invoice text, p_end timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
declare
    buyer uuid;
    ref uuid;
    cycle public.stripe_link_cycles;
begin
    if p_kind in ('payment', 'bind') then
        select user_id into strict buyer from public.stripe_checkout_refs
        where id = p_reference and plan_code = p_plan;
    end if;
    if p_kind = 'payment' and p_plan in ('credit_pack_starter', 'monthly_pro_once', 'lifetime_pro') then
        perform public.fulfill_stripe_payment(p_event_id, p_session, buyer, p_plan, p_cents, p_created, null, null);
        return;
    end if;
    if p_kind not in ('bind', 'active', 'invoice') or p_plan <> 'monthly_pro_auto' or p_cents <> 2990 then
        raise exception 'BAD_SUBSCRIPTION_EVENT';
    end if;

    -- Serialize all three sources on this subscription. Never move an existing
    -- binding to another customer or order, even when Stripe repeats an event.
    insert into public.stripe_link_subscriptions as sub(subscription_id, customer_id, reference_id)
        values (p_subscription, p_customer, case when p_kind = 'bind' then p_reference end)
        on conflict (subscription_id) do update
        set reference_id = coalesce(sub.reference_id, excluded.reference_id)
        where sub.customer_id = excluded.customer_id and
          (sub.reference_id is null or excluded.reference_id is null or sub.reference_id = excluded.reference_id)
        returning reference_id into ref;
    if not found then raise exception 'ORDER_OWNER_MISMATCH'; end if;

    if p_kind <> 'bind' then
        insert into public.stripe_link_cycles as c(subscription_id, invoice_id, period_end, active_seen, paid_event, paid_at)
            values (p_subscription, p_invoice, p_end, p_kind = 'active',
                    case when p_kind = 'invoice' then p_event_id end,
                    case when p_kind = 'invoice' then p_created end)
            on conflict (subscription_id, invoice_id) do update
            set active_seen = c.active_seen or excluded.active_seen,
                paid_event = coalesce(c.paid_event, excluded.paid_event),
                paid_at = coalesce(c.paid_at, excluded.paid_at)
            where c.period_end = excluded.period_end;
        if not found then raise exception 'ORDER_PERIOD_MISMATCH'; end if;
    end if;

    if ref is null then return; end if;
    select user_id into strict buyer from public.stripe_checkout_refs
        where id = ref and plan_code = p_plan;
    for cycle in select * from public.stripe_link_cycles c
        where c.subscription_id = p_subscription and c.active_seen
          and c.paid_event is not null and c.period_end > now()
          and not exists (select from public.stripe_payments where payment_id = c.invoice_id)
    loop
        perform public.fulfill_stripe_payment(cycle.paid_event, cycle.invoice_id, buyer,
            p_plan, p_cents, cycle.paid_at, p_subscription, cycle.period_end);
    end loop;
end;
$$;

revoke execute on function public.record_stripe_link_event(text,text,integer,text,timestamptz,uuid,text,text,text,text,timestamptz)
    from public,anon,authenticated;
grant execute on function public.record_stripe_link_event(text,text,integer,text,timestamptz,uuid,text,text,text,text,timestamptz)
    to service_role;
commit;
