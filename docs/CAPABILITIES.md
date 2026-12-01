# Capability and exclusion contract

| Capability                         | Why it belongs                                                                  | Replacement boundary                                   |
| ---------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Identity and session recovery      | Every private app needs verified users                                          | Supabase Auth adapter; browser identity client         |
| Minimal profile                    | Demonstrates an actor-owned persistence path without a business domain          | Account application port                               |
| Private files                      | Demonstrates owned storage and bounded uploads                                  | File-store application port                            |
| Typed config and contracts         | Prevents invalid input crossing trust boundaries                                | Zod boundary schemas                                   |
| Errors, request IDs and readiness  | Makes failure diagnosable without exposing private values                       | HTTP middleware and provider adapter                   |
| Accessible shell and feedback      | Gives learners usable pages from the start                                      | UI primitives, tokens and feature screens              |
| Authenticated system MCP           | Establishes a safe Claude integration seam                                      | MCP transport; no product tools                        |
| Migrations, tests and provisioning | Makes a change repeatable and reviewable                                        | Versioned source and local/CI commands                 |
| This week (Chilli, Epic 1)         | Members see open weeks and the pages from the start, and keep their own ticks   | Weeks module: week, tick and start-page ports          |
| The challenge (Chilli, Epic 2)     | Members post a photo with a few words, see each other's posts and give chillies | Challenge module: member, post, photo and chilli ports |

Chilli Community's first journey, This week, adds open weeks (recipe, video, post), each member's own ticks and the two pages from the start; the local and check databases hold practice content only (`supabase/seed.sql`). The second journey, The challenge, adds Chilli's member list and the week's posts: members only ever see posts by members, photos are private files shared between members through the app (never a public link, 2 MB, JPG, PNG or WebP, made smaller on the member's phone first), and chillies are one per member per post, never on your own. Until Epic 3, the member list holds practice members added on this computer. Still no payments, teams or fabricated contacts. Course content stays in the LMS/vault. This application has no runtime dependency on either.

Files are private, restricted to approved formats, limited to 2 MB and downloaded as attachments. The current list shows up to 100 files. The browser never submits an owner ID for profile, file or tick operations. Week photos and the practice video are served with the app's pages, so a file's exact address opens without sign-in; the week's words and every tick need sign-in.

Pending hardening before release: durable quota enforcement/alerts, audit-event adapter, deployment environments and backup/recovery tooling. See REVIEW.md rather than interpreting the planned architecture as completed behaviour.
