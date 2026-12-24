# Ni'ma (نِعمة)

Arabic RTL website that passes surplus, never-served food from restaurants and wedding venues to verified charities.

## Run & Operate

- Workflows: `artifacts/nima: web` (site) and `artifacts/api-server: API Server` (/api)
- `pnpm run db:migrate` — apply pending SQL files in `lib/db/migrations` once each
- `pnpm run db:seed` — fictional demo data (development only); rerun to refresh open donation deadlines
- `pnpm run check` — typecheck; `pnpm test` — auth, donation and reservation checks (needs API running and seed data; removes its own data)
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
- Deadlines are enforced lazily before reads and writes; no timers.
- All booking decisions go through `services/reservations.ts`; lock the batch row first.
- Batches have no area column: a charity's service area matches when it appears in the pickup address.
- Batch images, private evidence and logos are on local disk (`UPLOAD_DIR`, per TECH_STACK); this does not persist in a published deployment.

## Product

Phase 1 (done): public landing page, sign-in for donor/charity/admin, read-only dashboards, admin organization management.
Phase 2 (done): publishing and cancelling donations, charity vehicles, matching, reservations, admin coordination and safety review.
Phase 3: charity pickup confirmation in claim details, private evidence, sponsor agreements and fee accrual, partner profiles and role-based reports. Phase 3 tests use a disposable isolated schema.

## User preferences

- Competition build with limited time and credits: implement only the phase asked for, then stop.
- Follow the Stitch design; do not redesign.
