-- Only change the price of the existing one-time pack. Leave all wallets intact.
do $$
begin
    update public.plans set price_usd = 9.99
    where plan_code = 'credit_pack_starter' and is_active
      and credits_delta = 2000 and price_usd in (2.99, 9.99);
    if not found then
        raise exception 'Unexpected Welcome Pack configuration';
    end if;
end;
$$;
