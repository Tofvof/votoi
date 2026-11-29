# VOTOI v1.0.0

VOTOI is a free Vietnamese-language learning workspace for English and Simplified Mandarin. The frontend uses React, TypeScript and Vite. Express serves the API and can serve the built frontend on the same origin. Prisma manages PostgreSQL. See the [release report](docs/v1-release.md), [browser captures](docs/visual-qa) and [dictionary attribution](DATA_ATTRIBUTION.md).

## Configuration and local development

Use Node.js 22.12+ or 24, npm and PostgreSQL with the `pg_trgm` extension available. Copy `backend/.env.example` to `backend/.env`. Set unique credentials, a private random JWT signing secret, the API port and the frontend origin. Use a schema-owning migration identity and a separate application identity with DML access to current and future tables and sequences. The Windows [database bootstrap](backend/scripts/bootstrap-local-db.sql) sets up these roles. Keep credentials and backups outside source control.

In each package, run `npm ci`. From `backend`, run `npm run db:generate`. Apply migrations with `npm run db:deploy` while `DATABASE_URL` points to the migration role. Restore the application URL before starting the API. On Windows, `backend/scripts/deploy-local.ps1` switches the two configured roles for migration and seed. On other platforms run `npm run db:seed` with the application role after migration.

From `backend`, preview each data operation, review its counts, then apply. Bundled catalogs and classification files support offline release imports.

```sh
npm run db:vocabulary
npm run db:vocabulary -- --apply
npm run db:classify
npm run db:classify -- --apply
npm run db:mandarin
npm run db:mandarin -- --apply
```

Run `npm run dev` in separate terminals under backend and frontend. Open the Vite URL on port 3000. It proxies API requests to the backend. Guest progress stays on the device. Registered accounts persist learning activity per language in PostgreSQL.

## Production handoff

1. Take a PostgreSQL custom-format backup before changing the target database. Use `pg_dump --format=custom --file=<backup> <database>` with protected PostgreSQL credentials. Check the contents with `pg_restore --list <backup>` and rehearse restoring into an empty separate database.
2. Install package dependencies, generate the Prisma client, and run `npm run build` in both packages. Retain the backend scripts, Prisma schema/migrations, data directory, license notices and frontend dist alongside the application.
3. Configure production HTTPS origin, `NODE_ENV=production`, `COOKIE_SECURE=true` and the exact trusted proxy hop count. Terminate TLS at the proxy. Keep migrations and catalog imports in a single release job. The auth rate limiter is per process. Configure a shared edge limit for multiple replicas.
4. Apply migrations, seed and import the catalogs as described above. Start `npm start` from backend. `FRONTEND_DIST` resolves relative to the backend working directory or accepts an absolute path. Check `/healthz`, a deep link such as `/dictionary`, and sign-in over HTTPS.
5. Recovery email is optional. Enable `VITE_PASSWORD_RECOVERY_ENABLED=true` in the frontend build only after setting the backend provider key and sender and verifying delivery. Speech requires a supported browser and installed voices.
6. To roll back indexes use [the release SQL](backend/scripts/rollback-dictionary-indexes.sql). For a broader rollback, stop writers, restore the pre-release backup into a separate database, verify it, and switch the connection and application version together. Reconcile any post-backup activity before switching.

## Verification

From frontend run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. From backend run `npm test` and `npm run build`. Set `TEST_DATABASE_URL` to a separate migrated and seeded database for `npm run test:integration`. The integration scenario checks cross-account access, review scheduling, duplicate submissions, quiz scoring and activity persistence.

To reproduce the screenshots, run `node scripts/visual-qa.mjs` from frontend with the local preview running. Set `CHROMIUM_BINARY` to an installed Chromium executable outside the default Windows Edge location. For signed-in checks, serve the built frontend and API together on local port 4100 or 4101 against the disposable database, import Mandarin there, then set `VOTOI_PREVIEW_ORIGIN`, `VOTOI_TEST_JOURNEY=1` and `VOTOI_JOURNEY_ONLY=1` before running the script. The flow creates a temporary learner in that database.
