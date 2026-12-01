-- Epic 3, Members and publishing: a Gumroad sale lets the buyer in.
-- Gumroad's sale notification ("Ping", https://gumroad.com/ping) is an unsigned form post.
-- It is trusted only when it arrives at the address with Chilli's private part (kept here as a
-- SHA-256 fingerprint, never the private part itself) and names Chilli's product.
-- Every message is handled once, inside the same transaction that changes the membership.

create table public.gumroad_connection (
  id boolean primary key default true check (id),
  product text not null check (char_length(product) between 1 and 200),
  key_hash bytea not null check (octet_length(key_hash) = 32),
  connected_at timestamptz not null default now()
);
alter table public.gumroad_connection enable row level security;
revoke all on public.gumroad_connection from anon, authenticated;

-- One row per Gumroad message handled: the lasting record that makes the same message count once.
create table public.gumroad_notifications (
  key text primary key check (char_length(key) <= 400),
  kind text not null,
  sale_id text,
  subscription_id text,
  email text,
  outcome text not null default 'received',
  received_at timestamptz not null default now()
);
alter table public.gumroad_notifications enable row level security;
revoke all on public.gumroad_notifications from anon, authenticated;

-- The founder makes (or replaces) the notification address. The private part is returned once.
create function public.connect_gumroad(p_product text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  private_part text := encode(extensions.gen_random_bytes(32), 'hex');
  product text := btrim(coalesce(p_product, ''));
begin
  if not public.is_founder((select auth.uid())) then
    raise exception 'NOT_FOUNDER' using errcode = '42501';
  end if;
  if char_length(product) not between 1 and 200 then
    raise exception 'PRODUCT_NEEDED' using errcode = '22023';
  end if;
  insert into public.gumroad_connection (id, product, key_hash, connected_at)
  values (true, product, extensions.digest(private_part, 'sha256'), now())
  on conflict (id) do update
    set product = excluded.product, key_hash = excluded.key_hash, connected_at = excluded.connected_at;
  return private_part;
end
$$;
revoke all on function public.connect_gumroad(text) from public, anon;
grant execute on function public.connect_gumroad(text) to authenticated;

create function public.gumroad_status() returns table (product text, connected_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_founder((select auth.uid())) then
    raise exception 'NOT_FOUNDER' using errcode = '42501';
  end if;
  return query select c.product, c.connected_at from public.gumroad_connection c where c.id;
end
$$;
revoke all on function public.gumroad_status() from public, anon;
grant execute on function public.gumroad_status() to authenticated;

-- Handles one Gumroad sale message. Returns 'accepted', 'duplicate', 'ignored' or 'refused'.
-- Refused and duplicate messages change nothing. Refunds and cancellations come in the next step.
create function public.gumroad_notification(p_key text, p_fields jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  connection public.gumroad_connection;
  kind text := coalesce(nullif(p_fields ->> 'resource_name', ''), 'sale');
  sale text := nullif(p_fields ->> 'sale_id', '');
  sub text := nullif(p_fields ->> 'subscription_id', '');
  mail text := lower(nullif(btrim(coalesce(p_fields ->> 'email', '')), ''));
  product_id text := coalesce(p_fields ->> 'product_id', '');
  short_id text := coalesce(p_fields ->> 'short_product_id', '');
  added integer;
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
  if kind <> 'sale' or p_fields ->> 'refunded' = 'true' then
    return 'ignored';
  end if;
  if sale is null or mail is null or char_length(mail) > 320 or mail !~ '^[^@\s]+@[^@\s]+$' then
    return 'refused';
  end if;
  insert into public.gumroad_notifications (key, kind, sale_id, subscription_id, email, outcome)
  values ('sale:' || sale, 'sale', sale, sub, mail, 'accepted')
  on conflict (key) do nothing;
  get diagnostics added = row_count;
  if added = 0 then
    return 'duplicate';
  end if;
  insert into public.memberships (email, sale_id, subscription_id, is_test)
  values (mail, sale, sub, p_fields ->> 'test' = 'true')
  on conflict (email) do update
    set sale_id = excluded.sale_id,
        subscription_id = coalesce(excluded.subscription_id, public.memberships.subscription_id),
        ends_at = null,
        ended_reason = null,
        is_test = excluded.is_test,
        updated_at = now();
  return 'accepted';
end
$$;
revoke all on function public.gumroad_notification(text, jsonb) from public;
-- Called by the app's doorway for Gumroad, which has no sign-in; the private part is the check.
grant execute on function public.gumroad_notification(text, jsonb) to anon, authenticated;
