# Week 14 | Start from the base app

| Account | Chilli copy |
| --- | --- |
| GitHub | The `week-14` branch holds this course snapshot. |
| Supabase | The local Chilli project runs on your computer. |
| Cloudflare | Wrangler runs the Worker on your computer. |

Follow [Try it locally](../DEVELOPING.md#try-it-locally) to start Supabase, run
`pnpm run setup` and start the API and browser app. The setup script connects
the Worker to the local database and creates a synthetic reviewer for automated
checks. It stores the reviewer details privately in `.local/reviewer.json`.

Open the [local app](http://127.0.0.1:21925). Choose **Create an account**,
enter a made-up address ending in `@example.test` and choose a practice
password of at least 12 characters. Submit the form. Local email confirmation
is off, so you can use the account straight away. Keep the details private.

On the Week 14 branch, open **Home**, then **My account**. Later weeks add
**This week**. Hosted confirmation, recovery and phone checks were still open
at this checkpoint.
