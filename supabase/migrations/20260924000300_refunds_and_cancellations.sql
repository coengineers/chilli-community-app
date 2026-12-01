-- Epic 3, Members and publishing: a refund or a cancellation ends access.
-- A refund ends it at once (the money has gone back). A cancellation ends it at the end of the month
-- paid for: Gumroad's "cancellation" message gives that time (cancelled_at), and its "subscription_ended"
-- message arrives when it has ended. A membership that restarts is active again, unless it was refunded.
-- Gumroad does not promise the order, so a refund that arrives before its sale still counts.
-- Handles one Gumroad message. Returns 'accepted', 'duplicate', 'ignored' or 'refused'.
-- Refused and duplicate messages change nothing.
create or replace function public.gumroad_notification(p_key text, p_fields jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  connection public.gumroad_connection;
  kind text := coalesce(nullif(p_fields ->> 'resource_name', ''), 'sale');
  sale text := nullif(p_fields ->> 'sale_id', '');
  sub text := nullif(p_fields ->> 'subscription_id', '');
  mail text := lower(nullif(btrim(coalesce(p_fields ->> 'email', p_fields ->> 'user_email', '')), ''));
  product_id text := coalesce(p_fields ->> 'product_id', '');
  short_id text := coalesce(p_fields ->> 'short_product_id', '');
  ends timestamptz;
  reason text;
  note_key text;
  added integer;
  result_note text := 'accepted';
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or jsonb_typeof(p_fields) <> 'object' then
    return 'refused';
  end if;
  select * into connection from public.gumroad_connection c where c.id;
  if not found or extensions.digest(p_key, 'sha256') <> connection.key_hash then
    return 'refused';
  end if;
  if connection.product not in (product_id, short_id) then
    return 'refused';
  end if;
  -- A sale message that says it has been refunded is a refund.
  if kind = 'sale' and p_fields ->> 'refunded' = 'true' then
    kind := 'refund';
  end if;
  if mail is not null and (char_length(mail) > 320 or mail !~ '^[^@\s]+@[^@\s]+$') then
    return 'refused';
  end if;
  begin
    if kind in ('sale', 'refund') then
      if sale is null or mail is null then return 'refused'; end if;
      note_key := kind || ':' || sale;
    elsif kind = 'cancellation' then
      if p_fields ->> 'cancelled' is distinct from 'true' then return 'ignored'; end if;
      ends := (p_fields ->> 'cancelled_at')::timestamptz;
      if sub is null or ends is null then return 'refused'; end if;
      note_key := kind || ':' || sub || ':' || (p_fields ->> 'cancelled_at');
    elsif kind = 'subscription_ended' then
      ends := (p_fields ->> 'ended_at')::timestamptz;
      if sub is null or ends is null then return 'refused'; end if;
      reason := p_fields ->> 'ended_reason';
      if reason is null or reason not in ('cancelled', 'failed_payment', 'fixed_subscription_period_ended') then
        reason := 'cancelled';
      end if;
      note_key := kind || ':' || sub || ':' || (p_fields ->> 'ended_at');
    elsif kind = 'subscription_restarted' then
      if sub is null then return 'refused'; end if;
      note_key := kind || ':' || sub || ':' || coalesce(p_fields ->> 'restarted_at', '');
    else
      return 'ignored';
    end if;
  exception when others then
    -- A time Gumroad's format would never send.
    return 'refused';
  end;

  insert into public.gumroad_notifications (key, kind, sale_id, subscription_id, email)
  values (note_key, kind, sale, sub, mail)
  on conflict (key) do nothing;
  get diagnostics added = row_count;
  if added = 0 then
    return 'duplicate';
  end if;

  if kind = 'sale' then
    if exists (select 1 from public.gumroad_notifications n where n.key = 'refund:' || sale) then
      -- Gumroad does not promise the order: this sale was refunded before it arrived.
      insert into public.memberships (email, sale_id, subscription_id, ends_at, ended_reason, is_test)
      values (mail, sale, sub, now(), 'refunded', p_fields ->> 'test' = 'true')
      on conflict (email) do nothing;
      result_note := 'refunded first';
    else
      insert into public.memberships (email, sale_id, subscription_id, is_test)
      values (mail, sale, sub, p_fields ->> 'test' = 'true')
      on conflict (email) do update
        set sale_id = excluded.sale_id,
            subscription_id = coalesce(excluded.subscription_id, public.memberships.subscription_id),
            ends_at = null,
            ended_reason = null,
            is_test = excluded.is_test,
            updated_at = now();
    end if;
  elsif kind = 'refund' then
    insert into public.memberships (email, sale_id, subscription_id, ends_at, ended_reason, is_test)
    values (mail, sale, sub, now(), 'refunded', p_fields ->> 'test' = 'true')
    on conflict (email) do update
      set ends_at = least(coalesce(public.memberships.ends_at, now()), now()),
          ended_reason = 'refunded',
          updated_at = now();
  elsif kind in ('cancellation', 'subscription_ended') then
    update public.memberships m
      set ends_at = least(coalesce(m.ends_at, ends), ends),
          ended_reason = case
            when m.ends_at is not null and m.ends_at <= ends then m.ended_reason
            else coalesce(reason, 'cancelled') end,
          updated_at = now()
      where m.subscription_id = sub or (mail is not null and m.email = mail);
    if not found then result_note := 'no member'; end if;
  elsif kind = 'subscription_restarted' then
    update public.memberships m
      set ends_at = null, ended_reason = null, updated_at = now()
      where (m.subscription_id = sub or (mail is not null and m.email = mail))
        and m.ended_reason is distinct from 'refunded';
    if not found then result_note := 'no member'; end if;
  end if;

  update public.gumroad_notifications set outcome = result_note where gumroad_notifications.key = note_key;
  return 'accepted';
end
$$;
