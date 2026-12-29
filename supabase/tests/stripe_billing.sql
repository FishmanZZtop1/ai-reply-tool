-- Run in a disposable migrated database with auth.users available. No Stripe calls.
begin;
do $$
declare
    buyer uuid := gen_random_uuid();
    other_user uuid := gen_random_uuid();
    wallet public.wallets;
    rpc regprocedure := 'public.fulfill_stripe_payment(text,text,uuid,text,integer,timestamptz,text,timestamptz)'::regprocedure;
begin
    assert not has_function_privilege('anon', rpc, 'execute');
    assert not has_function_privilege('authenticated', rpc, 'execute');
    assert has_function_privilege('service_role', rpc, 'execute');
    assert not has_function_privilege('authenticated', 'public.add_credits(uuid,integer,text,jsonb)', 'execute');
    assert not exists (
        select from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('consume_credits', 'refresh_timed_credits', 'redeem_invite_code', 'enforce_rate_limit')
        and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute')
            or not has_function_privilege('service_role', oid, 'execute'))
    );
    assert not has_table_privilege('authenticated', 'public.stripe_payments', 'select');
    insert into auth.users(id, email) values (buyer, buyer || '@example.invalid'), (other_user, other_user || '@example.invalid');

    perform public.fulfill_stripe_payment('evt_pack', 'cs_pack', buyer, 'credit_pack_starter', 299, now(), null, null);
    perform public.fulfill_stripe_payment('evt_pack', 'cs_pack', buyer, 'credit_pack_starter', 299, now(), null, null);
    perform public.fulfill_stripe_payment('evt_retry', 'cs_pack', buyer, 'credit_pack_starter', 299, now(), null, null);
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.permanent_credits = 2500 and wallet.credits = 2500 and wallet.tier = 'free';
    assert (select count(*) from public.credit_ledger where user_id = buyer and reason = 'stripe_checkout_completed') = 1;

    perform public.fulfill_stripe_payment('evt_old', 'cs_old', buyer, 'monthly_pro_once', 3990, now() - interval '2 months', null, null);
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.tier = 'free' and wallet.timed_credits = 0;
    perform public.fulfill_stripe_payment('evt_pass', 'cs_pass', buyer, 'monthly_pro_once', 3990, now(), null, null);
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.subscription_expires_at = now() + interval '1 month' and wallet.timed_credits = 2000;
    perform public.consume_credits(buyer, 100, 'test');
    perform public.fulfill_stripe_payment('evt_2', 'in_2', buyer, 'monthly_pro_auto', 2990, now(), 'sub_1', now() + interval '3 months');
    perform public.fulfill_stripe_payment('evt_1', 'in_1', buyer, 'monthly_pro_auto', 2990, now(), 'sub_1', now() + interval '2 months');
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.subscription_expires_at = now() + interval '3 months' and wallet.timed_credits = 1900;
    assert wallet.permanent_credits = 2500 and wallet.credits = 4400;
    begin
        perform public.fulfill_stripe_payment('evt_3', 'in_3', other_user, 'monthly_pro_auto', 2990, now(), 'sub_1', now() + interval '4 months');
        raise exception 'wrong owner was accepted';
    exception when raise_exception then
        assert sqlerrm = 'SUBSCRIPTION_OWNER_MISMATCH';
    end;
    assert not exists (select from public.stripe_payments where payment_id = 'in_3');
    perform public.fulfill_stripe_payment('evt_3', 'in_3', buyer, 'monthly_pro_auto', 2990, now(), 'sub_1', now() + interval '4 months');
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.subscription_expires_at = now() + interval '4 months';

    update public.user_subscriptions set current_period_end = now() where user_id = buyer;
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.tier = 'free' and wallet.timed_credits = 0 and wallet.credits = 2500;
    perform public.fulfill_stripe_payment('evt_life', 'cs_life', buyer, 'lifetime_pro', 18800, now(), null, null);
    perform public.fulfill_stripe_payment('evt_4', 'in_4', buyer, 'monthly_pro_auto', 2990, now(), 'sub_1', now() + interval '1 month');
    update public.wallets set tier = 'free', subscription_status = 'cancelled' where user_id = buyer;
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.tier = 'elite' and wallet.timed_credits = 5000 and wallet.subscription_expires_at is null;

    -- Historical Creem rows have no external ID. They continue to work on their own and after an expired pass.
    insert into public.user_subscriptions(user_id, plan_code, status) values (other_user, 'monthly_pro_auto', 'active');
    update public.wallets set tier = 'pro', subscription_status = 'active' where user_id = other_user;
    wallet := public.refresh_timed_credits(other_user);
    assert wallet.tier = 'pro' and wallet.timed_credits = 2000;
    perform public.fulfill_stripe_payment('evt_other', 'cs_other', other_user, 'monthly_pro_once', 3990, now() - interval '2 months', null, null);
    wallet := public.refresh_timed_credits(other_user);
    assert wallet.tier = 'pro' and wallet.timed_credits = 2000 and wallet.subscription_expires_at is null;
end;
$$;
rollback;
