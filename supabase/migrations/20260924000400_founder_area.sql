-- Epic 3, Members and publishing: the founder’s area.
-- The members list for the founder’s area: paid members from Gumroad and practice members on this computer.
create function public.founder_members()
returns table (email text, joined_at timestamptz, source text, ends_at timestamptz, ended_reason text, is_test boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_founder((select auth.uid())) then
    raise exception 'NOT_FOUNDER' using errcode = '42501';
  end if;
  return query
    select m.email, m.joined_at, 'gumroad'::text, m.ends_at, m.ended_reason, m.is_test
    from public.memberships m
    union all
    select lower(u.email), p.added_at, 'practice'::text, null::timestamptz, null::text, true
    from public.members p join auth.users u on u.id = p.member_id
    order by 2 desc
    limit 500;
end
$$;
revoke all on function public.founder_members() from public, anon;
grant execute on function public.founder_members() to authenticated;
