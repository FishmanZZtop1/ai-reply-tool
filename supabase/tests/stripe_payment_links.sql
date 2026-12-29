-- Disposable migrated database only. Simulate validated webhook inputs, never call Stripe.
begin;
set local plpgsql.check_asserts = on;
do $$
declare
    rpc regprocedure := 'public.record_stripe_link_event(text,text,integer,text,timestamptz,uuid,text,text,text,text,timestamptz)'::regprocedure;
    buyer uuid := gen_random_uuid();
    other_user uuid := gen_random_uuid();
    order_id uuid;
    other_order uuid;
    pack_order uuid;
    plan text := 'monthly_pro_auto';
    first_end timestamptz := now() + interval '1 month';
    next_end timestamptz := now() + interval '2 months';
    seq text[];
    kind text;
    stage integer;
    sub text;
    customer text;
    invoice text;
    wallet public.wallets;
    rel regclass;
begin
    assert not has_function_privilege('anon', rpc, 'execute');
    assert not has_function_privilege('authenticated', rpc, 'execute');
    assert has_function_privilege('service_role', rpc, 'execute');
    foreach rel in array array['public.stripe_checkout_refs'::regclass, 'public.stripe_link_subscriptions'::regclass,
                               'public.stripe_link_cycles'::regclass] loop
        assert (select relrowsecurity from pg_class where oid = rel);
        assert not has_table_privilege('anon', rel, 'select, insert, update, delete');
        assert not has_table_privilege('authenticated', rel, 'select, insert, update, delete');
    end loop;
    assert has_table_privilege('service_role', 'public.stripe_checkout_refs', 'insert');
    assert has_table_privilege('service_role', 'public.stripe_checkout_refs', 'select');

    insert into auth.users(id, email) values (buyer, buyer || '@example.invalid'), (other_user, other_user || '@example.invalid');
    insert into public.stripe_checkout_refs(user_id, plan_code) values (other_user, plan) returning id into other_order;
    insert into public.stripe_checkout_refs(user_id, plan_code) values (buyer, 'credit_pack_starter') returning id into pack_order;

    -- Unknown order, mismatched plan, or incorrect amount must not grant anything.
    begin
        perform public.record_stripe_link_event('payment','credit_pack_starter',299,'evt_unknown',now(),gen_random_uuid(),'cs_bad',null,null,null,null);
        raise exception 'accepted unknown reference';
    exception when no_data_found then null;
    end;
    begin
        perform public.record_stripe_link_event('bind',plan,2990,'evt_bad',now(),pack_order,'cs_bad','cus_bad','sub_bad',null,null);
        raise exception 'accepted order for another plan';
    exception when no_data_found then null;
    end;
    begin
        perform public.record_stripe_link_event('payment','credit_pack_starter',1,'evt_bad',now(),pack_order,'cs_bad',null,null,null,null);
        raise exception 'accepted wrong price';
    exception when no_data_found then null;
    end;
    begin
        perform public.record_stripe_link_event('bind',plan,299,'evt_bad',now(),other_order,'cs_bad','cus_bad','sub_bad',null,null);
        raise exception 'accepted a wrong recurring price';
    exception when raise_exception then assert sqlerrm = 'BAD_SUBSCRIPTION_EVENT';
    end;
    assert not exists (select from public.stripe_payments where payment_id = 'cs_bad');
    assert not exists (select from public.stripe_link_subscriptions where subscription_id = 'sub_bad');

    -- A repeated event or a second event for the same Checkout Session grants the pack once.
    perform public.record_stripe_link_event('payment','credit_pack_starter',299,'evt_pack',now(),pack_order,'cs_pack',null,null,null,null);
    perform public.record_stripe_link_event('payment','credit_pack_starter',299,'evt_pack',now(),pack_order,'cs_pack',null,null,null,null);
    perform public.record_stripe_link_event('payment','credit_pack_starter',299,'evt_retry',now(),pack_order,'cs_pack',null,null,null,null);
    assert (select permanent_credits from public.wallets where user_id = buyer) = 2500;
    assert (select count(*) from public.credit_ledger where user_id = buyer and reason = 'stripe_checkout_completed') = 1;

    insert into public.stripe_checkout_refs(user_id, plan_code) values (buyer, 'monthly_pro_once') returning id into order_id;
    perform public.record_stripe_link_event('payment','monthly_pro_once',3990,'evt_pass',now(),order_id,'cs_pass',null,null,null,null);
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.tier = 'pro' and wallet.subscription_expires_at = first_end;
    insert into public.stripe_checkout_refs(user_id, plan_code) values (buyer, 'lifetime_pro') returning id into order_id;
    perform public.record_stripe_link_event('payment','lifetime_pro',18800,'evt_life',now(),order_id,'cs_life',null,null,null,null);
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.tier = 'elite' and wallet.timed_credits = 5000 and wallet.permanent_credits = 2500;

    -- Use a fresh wallet per permutation so an earlier success cannot mask a missed grant.
    foreach seq slice 1 in array array[
        ['bind','active','invoice'], ['bind','invoice','active'],
        ['active','bind','invoice'], ['active','invoice','bind'],
        ['invoice','bind','active'], ['invoice','active','bind']
    ] loop
        buyer := gen_random_uuid();
        insert into auth.users(id, email) values (buyer, buyer || '@example.invalid');
        insert into public.stripe_checkout_refs(user_id, plan_code) values (buyer, plan) returning id into order_id;
        sub := 'sub_' || array_to_string(seq, '');
        customer := 'cus_' || sub;
        invoice := 'in_' || sub;
        stage := 0;
        foreach kind in array seq loop
            stage := stage + 1;
            for attempt in 1..2 loop
                perform public.record_stripe_link_event(kind, plan, 2990, 'evt_' || kind || sub, now(),
                    case when kind = 'bind' then order_id end, case when kind = 'bind' then 'cs_' || sub end,
                    customer, sub, case when kind <> 'bind' then invoice end, case when kind <> 'bind' then first_end end);
                wallet := public.refresh_timed_credits(buyer);
                if stage < 3 then
                    assert wallet.tier = 'free' and wallet.timed_credits = 0, sub;
                    assert not exists (select from public.stripe_payments where payment_id = invoice), sub;
                else
                    assert wallet.tier = 'pro' and wallet.subscription_expires_at = first_end and wallet.timed_credits = 2000, sub;
                    assert (select count(*) from public.stripe_payments where user_id = buyer and payment_id = invoice
                            and event_id = 'evt_invoice' || sub) = 1, sub;
                end if;
            end loop;
        end loop;
    end loop;

    -- Subscription cannot move to another buyer, and a different customer cannot renew it.
    begin
        perform public.record_stripe_link_event('bind',plan,2990,'evt_wrong',now(),other_order,'cs_wrong',customer,sub,null,null);
        raise exception 'accepted a different owner';
    exception when raise_exception then assert sqlerrm = 'ORDER_OWNER_MISMATCH';
    end;
    begin
        perform public.record_stripe_link_event('invoice',plan,2990,'evt_wrong',now(),null,null,'cus_other',sub,'in_next',next_end);
        raise exception 'accepted a different customer';
    exception when raise_exception then assert sqlerrm = 'ORDER_OWNER_MISMATCH';
    end;
    assert (select reference_id from public.stripe_link_subscriptions where subscription_id = sub) = order_id;
    assert not exists (select from public.stripe_payments where user_id = other_user);

    perform public.consume_credits(buyer, 100, 'test');
    perform public.record_stripe_link_event('invoice',plan,2990,'evt_next',now(),null,null,customer,sub,'in_next',next_end);
    begin
        perform public.record_stripe_link_event('active',plan,2990,'evt_wrong',now(),null,null,customer,sub,'in_next',first_end);
        raise exception 'matched different periods';
    exception when raise_exception then assert sqlerrm = 'ORDER_PERIOD_MISMATCH';
    end;
    assert not exists (select from public.stripe_payments where payment_id = 'in_next');
    assert (select current_period_end from public.user_subscriptions where user_id = buyer) = first_end;
    perform public.record_stripe_link_event('active',plan,2990,'evt_renew',now(),null,null,customer,sub,'in_next',next_end);
    perform public.record_stripe_link_event('invoice',plan,2990,'evt_retry_next',now(),null,null,customer,sub,'in_next',next_end);
    perform public.record_stripe_link_event('active',plan,2990,'evt_late',now(),null,null,customer,sub,invoice,first_end);
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.subscription_expires_at = next_end and wallet.timed_credits = 1900;
    assert (select count(*) from public.stripe_payments where user_id = buyer) = 2;
    -- A later cycle can be reconciled first. Filling the gap must not shorten access.
    perform public.record_stripe_link_event('active',plan,2990,'evt_four',now(),null,null,customer,sub,'in_four',now() + interval '4 months');
    assert (select current_period_end from public.user_subscriptions where user_id = buyer) = next_end;
    perform public.record_stripe_link_event('invoice',plan,2990,'evt_paid_four',now(),null,null,customer,sub,'in_four',now() + interval '4 months');
    perform public.record_stripe_link_event('active',plan,2990,'evt_three',now(),null,null,customer,sub,'in_three',now() + interval '3 months');
    perform public.record_stripe_link_event('invoice',plan,2990,'evt_paid_three',now(),null,null,customer,sub,'in_three',now() + interval '3 months');
    perform public.record_stripe_link_event('active',plan,2990,'evt_old',now(),null,null,customer,sub,'in_old',now() - interval '1 day');
    perform public.record_stripe_link_event('invoice',plan,2990,'evt_paid_old',now(),null,null,customer,sub,'in_old',now() - interval '1 day');
    assert not exists (select from public.stripe_payments where payment_id = 'in_old');
    assert (select count(*) from public.stripe_payments where user_id = buyer) = 4;
    assert (select count(*) from public.user_subscriptions where user_id = buyer) = 1;
    wallet := public.refresh_timed_credits(buyer);
    assert wallet.subscription_expires_at = now() + interval '4 months' and wallet.timed_credits = 1900;
end;
$$;
rollback;
