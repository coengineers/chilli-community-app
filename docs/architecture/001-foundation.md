# ADR 001: an independent foundation for each business

Decision date: 20 September 2026. Implementation in progress; deployment and human acceptance pending.

## Contract

Every learner gets an independent private repository. This base supplies sign-in, session restoration, profile settings, private files, accessible navigation, health checks, typed boundaries and verification. It contains no customers, sales, recipes, membership, payments or invented business evidence. Chilli Community starts from exactly the same base and adds its reviewed product requirements during Ship.

## Evidence reviewed

The live W00 CRM task 7818b155-e588-4fac-abe4-ea4b4187af61, session RULINGS.md, PRD.md v1.1, course-structure.json and W00 proposal agree on scope. The existing Ship scaffold uses React, Hono, tRPC, Zod and Postgres but has a Node host and delivery-item schema; its health router has no actor context. It is not an adequate unchanged baseline. The LMS uses its own identity and database: this application must not share its credentials or require LMS availability. LMS integration is a course handoff, not a runtime dependency.

## Options

| Option                             | Cost and complexity                                                                  | Decision                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------- |
| React + Hono Worker + Supabase     | Static delivery, stateless API, managed identity and Postgres; two provider accounts | Selected, subject to deployment proof         |
| Existing Node/Railway scaffold     | Familiar but always-on paid runtime and product-specific data                        | Optional future adapter, not the free default |
| Cloudflare D1 with custom identity | Fewer providers but identity/recovery would become owned security work               | Rejected for this baseline                    |
| Full-stack SSR framework           | Useful for public content/SEO, adds server rendering to a mostly private app         | Revisit when a product needs it               |

Use React/Vite, TanStack Router/Query, Hono, tRPC, Zod, Supabase Auth/Postgres/Storage and Drizzle schema/migrations. The Worker serves static assets and API on one origin in the reference deployment. These remain separate source tiers, and may be deployed separately later. One origin removes unnecessary CORS configuration for beginners. Database access uses the actor's JWT through the Data API: no service-role key in the application runtime.

Product modules have domain, application, infrastructure and transport layers. Domain knows only its own rules; application owns ports; infrastructure implements them; transport validates and maps. The composition root wires them. The browser imports shared contracts, not server implementations, except an erased tRPC router type. Automated dependency checks will enforce this.

Local development uses genuine local Supabase, including email capture for recovery, rather than fake browser-only authentication. Hosted reference authentication uses GitHub OAuth so no purchased email domain is needed. Email/password is a local learning convenience; hosted email requires separately configured production SMTP. A local-only synthetic account is explicitly labelled.

## Quality attributes and operational limits

Initial pilot assumption: 20 active people, one region, files up to 2 MiB, bounded lists of 100 files. Targets: authenticated p95 under 500 ms on the recorded local machine at 20 requests/s for 10 minutes, 100 maximum concurrent requests, below 1% errors. This is a comparison baseline, not a hosting guarantee. Hosted CPU must separately fit Workers Free. A failed dependency returns a safe retryable failure, never another user's data.

Availability: no free-provider SLA; detect outages through readiness and provider dashboards. Recovery target: restore a tested daily export within four hours; at most 24 hours of lost data only when daily exports actually run. Security: every private operation verifies identity and ownership; cross-user database and storage tests; no secrets in client artefacts. Maintainability: one command verifies boundaries, types, tests, migrations, build, secrets and dependencies.

First bottlenecks are database/egress quotas, auth round trips and Worker CPU. Investigate at 70% quota, stop nonessential uploads at 90%, do not automatically enable billing. Index actor-owned queries. Upgrade Postgres/Storage capacity in place; use CDN delivery for deliberately public media, never private files. Add a durable queue behind an owned application port for slow work. Extract a service only for measured independent scaling or isolation. Profile before changing providers.

## Review gates

Local approval precedes any push or cloud deployment, as the founder explicitly requested. Planned GitHub destination: coengineers/coengineers-learner-base, private, to be verified before creation. Local-only progress cannot establish the required free hosted receipt. Provider-plan, quota/pause, hosted OAuth, backup restore and CI evidence remain mandatory before W00 enters Review.

References: https://developers.cloudflare.com/workers/best-practices/workers-best-practices/ ; https://developers.cloudflare.com/workers/platform/pricing/ ; https://supabase.com/docs/guides/local-development/cli/getting-started . Consulted 20 September 2026.
