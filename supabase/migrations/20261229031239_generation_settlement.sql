begin;

-- Serialize a debit and its possible compensation on the same request. This also
-- covers a lost debit response when the edge function cannot know if it committed.
create or replace function public.charge_generation(
    p_user_id uuid, p_request_id uuid, p_amount integer, p_metadata jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    wallet public.wallets;
begin
    perform 1 from public.generation_events
    where user_id = p_user_id and request_id = p_request_id and status = 'running' for update;
    if not found then raise exception 'GENERATION_NOT_RUNNING'; end if;

    if exists (select from public.credit_ledger where user_id = p_user_id and reason = 'reply_generation'
               and metadata->>'request_id' = p_request_id::text) then
        raise exception 'GENERATION_ALREADY_CHARGED';
    end if;

    wallet := public.refresh_timed_credits(p_user_id);
    return public.consume_credits(p_user_id, p_amount, 'reply_generation',
        coalesce(p_metadata, '{}') || jsonb_build_object(
            'request_id', p_request_id, 'credits_charged', p_amount, 'daily_credit_quota', wallet.daily_credit_quota
        ));
end;
$$;

-- The first terminal state wins. Persist the reply or compensate its exact debit
-- in the same transaction as the status observed by generation-status.
create or replace function public.settle_generation(
    p_user_id uuid, p_request_id uuid, p_status text, p_latency_ms integer,
    p_replies jsonb default null, p_error_message text default null
) returns text language plpgsql security definer set search_path = '' as $$
declare
    current_status text;
    charge public.credit_ledger;
    wallet public.wallets;
    timed integer;
    permanent integer;
    patch jsonb;
begin
    select status into current_status from public.generation_events
    where user_id = p_user_id and request_id = p_request_id for update;
    if not found then raise exception 'GENERATION_NOT_FOUND'; end if;
    if current_status <> 'running' then return current_status; end if;

    select * into charge from public.credit_ledger
    where user_id = p_user_id and reason = 'reply_generation' and metadata->>'request_id' = p_request_id::text
    for update;

    if p_status = 'success' then
        if charge.id is null or jsonb_typeof(p_replies) is distinct from 'array'
           or jsonb_array_length(p_replies) = 0 or exists (
               select from jsonb_array_elements(p_replies) item
               where jsonb_typeof(item) <> 'string' or btrim(item #>> '{}') = ''
           ) then
            raise exception 'INVALID_GENERATION_RESULT';
        end if;
        patch := jsonb_build_object('status', 'success', 'replies', p_replies,
                                   'completed_at', now(), 'refund_applied', false);
    elsif p_status in ('model_timeout', 'model_error', 'invalid_perspective', 'internal_error', 'credit_consume_failed') then
        if charge.id is not null then
            timed := (charge.metadata->>'timed_spent')::integer;
            permanent := (charge.metadata->>'permanent_spent')::integer;
            if timed is null or permanent is null or timed < 0 or permanent < 0
               or charge.amount >= 0 or timed + permanent <> -charge.amount then
                raise exception 'INVALID_GENERATION_DEBIT';
            end if;

            wallet := public.refresh_timed_credits(p_user_id);
            -- A new UTC day or plan quota has replaced the original allowance.
            if wallet.timed_credits_last_reset is distinct from (charge.created_at at time zone 'utc')::date
               or wallet.daily_credit_quota is distinct from (charge.metadata->>'daily_credit_quota')::integer then
                timed := 0;
            else
                timed := least(timed, greatest(wallet.daily_credit_quota - wallet.timed_credits, 0));
            end if;
            update public.wallets set timed_credits = timed_credits + timed,
                permanent_credits = permanent_credits + permanent,
                credits = timed_credits + timed + permanent_credits + permanent, updated_at = now()
            where user_id = p_user_id;

            patch := jsonb_build_object('status', 'failed', 'refund_applied', true,
                'error_code', case when p_status = 'invalid_perspective' then 'invalid_reply_perspective' else p_status end,
                'error_message', p_error_message, 'timed_refunded', timed, 'permanent_refunded', permanent);
            insert into public.credit_ledger(user_id, amount, reason, metadata)
            values (p_user_id, timed + permanent, 'generation_refund', charge.metadata || patch);
        end if;
    else
        raise exception 'INVALID_GENERATION_STATUS';
    end if;

    if charge.id is not null then
        update public.credit_ledger set metadata = metadata || patch where id = charge.id;
    end if;
    update public.generation_events set status = p_status, latency_ms = p_latency_ms
    where user_id = p_user_id and request_id = p_request_id;
    return p_status;
end;
$$;

revoke all on function public.charge_generation(uuid,uuid,integer,jsonb),
    public.settle_generation(uuid,uuid,text,integer,jsonb,text) from public, anon, authenticated;
grant execute on function public.charge_generation(uuid,uuid,integer,jsonb),
    public.settle_generation(uuid,uuid,text,integer,jsonb,text) to service_role;
commit;
