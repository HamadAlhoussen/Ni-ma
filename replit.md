# Ni'ma (نِعمة)

Arabic RTL website that passes surplus, never-served food from restaurants and wedding venues to verified charities.

## Run & Operate

- Workflows: `artifacts/nima: web` (site) and `artifacts/api-server: API Server` (/api)
- `pnpm run db:migrate` — apply pending SQL files in `lib/db/migrations` once each
- `pnpm run db:seed` — fictional demo data (development only); rerun to refresh open donation deadlines
- `pnpm run check` — typecheck; `pnpm test` — auth/authorization checks (needs API running and seed data)
- `pnpm --filter @workspace/api-spec run codegen` — after editing the OpenAPI spec
- Env: `DATABASE_URL`, `SESSION_SECRET`; see `.env.example`
- Demo logins are written to `var/demo-accounts.txt` (gitignored)

## Where things live

- Specs from the user: `attached_assets/` (SRS = behavior, MVP = scope, Stitch export = visuals)
- Schema: `lib/db/migrations/` (source of truth); Drizzle mapping in `lib/db/src/schema/`
- API contract: `lib/api-spec/openapi.yaml`; server: `artifacts/api-server/src/{routes,controllers,services,middlewares}`
- Site: `artifacts/nima/src/`

## Architecture decisions

- The pnpm workspace replaces the single npm client/server/shared layout in TECH_STACK.md; libraries are unchanged.
- Never use `drizzle-kit push`: the supplied SQL has constraints managed by migrations.
- Session cookie is SameSite=None + Partitioned (preview iframe), so every write needs the X-CSRF-Token header.
- Deadlines are enforced lazily before dashboard reads; no timers.

## Product

Phase 1 (done): public landing page, sign-in for donor/charity/admin, read-only dashboards, admin organization management.
Later phases: publishing donations, reservations, pickup evidence upload, sponsorship management, partner profile.

## User preferences

- Competition build with limited time and credits: implement only the phase asked for, then stop.
- Follow the Stitch design; do not redesign.
