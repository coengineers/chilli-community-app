# Run the Chilli course snapshots locally

The course runner requires macOS and `lsof`. Use Node 22.19 or later,
pnpm 10.33.2, Docker Desktop and the Supabase CLI.
Start Docker Desktop and install the locked packages with
`pnpm install --frozen-lockfile`. A first install needs internet access.

From Week 17 or later, run `node scripts/course-local.mjs week-21` from the
repository in a standard Git checkout. Substitute any available week branch
with the same name pattern. The runner installs the selected week’s packages
offline, so those locked packages must already be in the pnpm cache.
The runner creates an isolated local database and opens the app at
[http://127.0.0.1:21925](http://127.0.0.1:21925). It creates local practice
accounts for this run. Stop the runner with Ctrl+C.

The optional browser checks need Google Chrome. With Week 21 checked out,
`node scripts/course-main-path.mjs` runs the Week 18 walkthrough and
`node scripts/course-security.mjs week-21` checks Week 21 membership boundaries with
Stripe requests mocked. Use `node shots.mjs week-21` for local captures. They
go to `.local/course-shots` by default. The Week 19 capture can also use a
local landing page you supply in `CHILLI_LANDING_HTML`.

For Stripe test Checkout, supply your own Stripe test credentials and test
price as environment variables. See [.env.example](../../.env.example) for
the names. The script takes the database key from its own local database.
Delivery from Stripe needs your own HTTPS test destination.
