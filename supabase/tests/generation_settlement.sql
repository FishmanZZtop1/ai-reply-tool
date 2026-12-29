-- Run on a disposable database after applying migrations. No external services.
begin;
create function pg_temp.fail_test_ledger_write() returns trigger language plpgsql as $$
begin
    if new.metadata->>'request_id' = current_setting('test.fail_ledger_id', true) then
        raise exception 'LEDGER_WRITE_FAILED';
    end if;
    return new;
end;
$$;
create trigger test_ledger_failure before update on public.credit_ledger
for each row execute function pg_temp.fail_test_ledger_write();
do $$
declare
    buyer uuid := gen_random_uuid();
    rid uuid;
    wallet public.wallets;
    rpc regprocedure;
    scenario text;
    result text;
begin
    foreach rpc in array array[
        'public.charge_generation(uuid,uuid,integer,jsonb)'::regprocedure,
        'public.settle_generation(uuid,uuid,text,integer,jsonb,text)'::regprocedure
    ] loop
        assert not has_function_privilege('anon', rpc, 'execute');
        assert not has_function_privilege('authenticated', rpc, 'execute');
        assert has_function_privilege('service_role', rpc, 'execute');
    end loop;

    insert into auth.users(id, email) values (buyer, buyer || '@example.invalid');
    foreach scenario in array array['mixed', 'permanent', 'timed', 'reset', 'downgrade', 'success', 'uncharged', 'lost_response'] loop
        rid := gen_random_uuid();
        insert into public.generation_events(user_id, request_id, message_hash, input_char_count, variations, language, model, status)
        values (buyer, rid, 'test', 4, 1, 'en', 'fixture', 'running');
        update public.wallets set tier = 'pro', subscription_status = 'active' where user_id = buyer;
        perform public.refresh_timed_credits(buyer);
        update public.wallets set permanent_credits = 500,
            timed_credits = case scenario when 'timed' then 200 when 'permanent' then 0 else 40 end
        where user_id = buyer;
        wallet := public.refresh_timed_credits(buyer);

        if scenario = 'uncharged' then
            perform public.settle_generation(buyer, rid, 'credit_consume_failed', 5);
            assert not exists (select from public.credit_ledger where metadata->>'request_id' = rid::text);
            continue;
        end if;

        perform public.charge_generation(buyer, rid, 100, '{"language":"en"}');
        begin
            perform public.charge_generation(buyer, rid, 100, '{}');
            raise exception 'duplicate charge was accepted';
        exception when raise_exception then
            assert sqlerrm = 'GENERATION_ALREADY_CHARGED';
        end;
        begin
            perform public.settle_generation(gen_random_uuid(), rid, 'model_error', 7);
            raise exception 'wrong user was accepted';
        exception when raise_exception then
            assert sqlerrm = 'GENERATION_NOT_FOUND';
        end;

        if scenario in ('mixed', 'success') then
            perform set_config('test.fail_ledger_id', rid::text, true);
            begin
                perform public.settle_generation(buyer, rid, case when scenario = 'success' then 'success' else 'model_error' end, 8, '["Reply"]');
                raise exception 'ledger failure was ignored';
            exception when raise_exception then
                assert sqlerrm = 'LEDGER_WRITE_FAILED';
            end;
            assert (select status from public.generation_events where request_id = rid) = 'running';
            assert (select credits from public.wallets where user_id = buyer) = wallet.credits - 100;
            assert not exists (select from public.credit_ledger where metadata->>'request_id' = rid::text and reason = 'generation_refund');
            perform set_config('test.fail_ledger_id', '', true);
        end if;
        if scenario = 'success' then
            begin
                perform public.settle_generation(buyer, rid, 'success', 8, '[]');
                raise exception 'empty success was accepted';
            exception when raise_exception then
                assert sqlerrm = 'INVALID_GENERATION_RESULT';
            end;
            assert (select status from public.generation_events where request_id = rid) = 'running';
            perform public.settle_generation(buyer, rid, 'success', 9, '["Reply"]');
            result := public.settle_generation(buyer, rid, 'internal_error', 10);
            assert result = 'success';
            assert (select metadata->'replies' from public.credit_ledger where metadata->>'request_id' = rid::text) = '["Reply"]'::jsonb;
            assert (select credits from public.wallets where user_id = buyer) = wallet.credits - 100;
            continue;
        elsif scenario = 'reset' then
            update public.credit_ledger set created_at = now() - interval '1 day' where metadata->>'request_id' = rid::text;
            update public.wallets set timed_credits_last_reset = (now() at time zone 'utc')::date - 1 where user_id = buyer;
            wallet.timed_credits := wallet.daily_credit_quota;
        elsif scenario = 'downgrade' then
            update public.wallets set tier = 'free', subscription_status = 'expired' where user_id = buyer;
            wallet.timed_credits := 0;
        end if;

        result := public.settle_generation(buyer, rid,
            case when scenario = 'lost_response' then 'credit_consume_failed' else 'model_error' end, 10, null, 'Unavailable');
        assert public.settle_generation(buyer, rid, 'internal_error', 11) = result;
        assert public.settle_generation(buyer, rid, 'success', 12, '["Late"]') = result;
        assert (select count(*) from public.credit_ledger where metadata->>'request_id' = rid::text and reason = 'generation_refund') = 1;
        assert (select amount from public.credit_ledger where metadata->>'request_id' = rid::text and reason = 'generation_refund') =
            case when scenario in ('reset', 'downgrade') then 60 else 100 end;
        assert (select metadata->>'refund_applied' from public.credit_ledger where metadata->>'request_id' = rid::text and reason = 'reply_generation') = 'true';
        assert (select timed_credits = wallet.timed_credits and permanent_credits = 500 and credits = wallet.timed_credits + 500
                from public.wallets where user_id = buyer), scenario;
    end loop;
end;
$$;
rollback;
