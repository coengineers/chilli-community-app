# Week 16 | The weekly post

Follow the [local setup](week-14-setup.md) and create two practice accounts.
Use `member-one@example.test` and `member-two@example.test`, with your own
practice passwords. Sign out after creating the first account so you can create
the second.

Keep the local Supabase project running. In a terminal connected to Docker
Desktop on your computer, run this command to add both accounts to the local
member list. If you chose other practice addresses, replace the two addresses
in the command with yours.

```sh
docker exec -i supabase_db_chilli-course-g01 psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
insert into public.members (member_id, is_practice)
select id, true
from auth.users
where email in ('member-one@example.test', 'member-two@example.test')
on conflict (member_id) do nothing;
SQL
```

On the first run, `INSERT 0 2` means both memberships were added. If fewer
were added and you have not run this command before, check that you created
both accounts with the addresses in the command.

Sign in with your first practice account and open **This week**. Add a
windowsill photo and a short note. Sign out and use your second practice
account to see the same post and add a chilli reaction. Only the author can
remove the post. Each account keeps its own ticks and private files.

The challenge stores photos privately and checks membership and ownership.
The hosted build, physical phone check and founder's person step were still
open at this checkpoint.
