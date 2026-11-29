# VOTOI product completion audit

> Historical verification. See the [v1.0.0 release report](docs/v1-release.md) for current results.


## Executive status

VOTOI has a React/Vite frontend connected to an Express/Prisma API, a PostgreSQL schema with migrations, account/session handling, language-scoped learning data, native Windows setup scripts, and frontend/backend CI workflows. The frontend has been refreshed with a consistent minimalist light design while preserving its existing routes and learning flows.

The local PostgreSQL 18.7 service was verified. The `votoi` database and least-privilege application/migration roles were provisioned safely; migrations and the seed completed, and `/healthz` returned `ok`. The updated backend integration flow passed against the separate disposable `votoi_test` database. During the current documentation pass, the API was started with PowerShell/npm and its database-backed `/healthz` returned `ok`; Vite returned HTTP 200. No migrations or seed were run during this smoke check. Docker was not run and container deployment is deferred; no container or volume-persistence behavior is claimed. Full browser-driven registration/login is also not claimed as verified. Provider credentials and reviewed non-English content are not present. Native setup and API reference are in [docs/release-readiness.md](./docs/release-readiness.md).

## Scope inspected

- Frontend React/Vite/TypeScript source, route/page modules, shared data store, authentication and API client, including the updated shared design system and responsive navigation.
- Backend Express app, route modules, authentication/validation/error middleware, service/configuration, Prisma schema, migrations, seed data, and unit/integration tests.
- Native PowerShell deployment scripts, environment examples, PostgreSQL migrations, and frontend/backend GitHub Actions workflows. Container deployment is deferred and is not part of the current Windows workflow.

## Existing frontend surface

The existing application pages remain in place:

- Dashboard
- Vocabulary
- Flashcards
- Quiz and TOEIC practice
- Workspace/calendar
- Insights/statistics
- AI Learning Assistant
- Settings
- Listening information page
- Registration/login and password recovery

Shared UI components, routing, and responsive styling remain in the existing React application; no replacement project or separate frontend architecture was introduced.

### Minimalist UI refresh

- Applied a warm light palette, restrained blue accents, consistent surfaces, borders, typography, and focus states.
- Refined the responsive sidebar, mobile drawer, top navigation, page headers, and shared buttons/cards/progress components.
- Updated the dashboard and existing learning, analytics, assistant, listening, and settings pages without changing the backend contract.
- Removed fabricated dashboard performance metrics; dashboard activity and progress values reflect available learning data and use empty states where appropriate. Vocabulary totals are labeled as words in the library rather than implying all catalog terms were personally saved.
- Manually visited 16 application routes at a 390px mobile viewport with no document-width overflow. Mobile navigation, desktop sidebar collapse, vocabulary search/details, and flashcard reveal were exercised in the browser.

## Implemented product behavior

### Accounts and security

- Registration and login use bcrypt password hashes; password hashes are not included in account responses.
- Short-lived access JWTs are kept in application memory. A rotating refresh token is stored as an HttpOnly cookie and its hash is stored server-side.
- Logout, refresh-session listing/revocation, password change, account deletion, and one-use, expiring password-reset tokens are implemented.
- Password reset email uses a Resend adapter. Delivery is not operational without `EMAIL_PROVIDER_API_KEY` and a valid `EMAIL_FROM`.
- Request bodies are validated, API errors are centralized, auth and assistant endpoints are rate-limited, and Helmet/CORS are configured.
- Private learning queries check the authenticated owner and language enrollment. Vocabulary progress, flashcards, quizzes, sessions, and statistics are language-scoped.

### Languages and learning

- English, Japanese, Korean, Simplified Chinese, French, German, Spanish, and Russian can be selected as learning languages; Vietnamese is present as a native/meaning language.
- Users can enroll in multiple target languages; each enrollment has its own goals and progress.
- Unicode vocabulary and language-specific pronunciation scheme values are supported by the schema and API.
- Vocabulary supports server-backed pagination, category/search/filtering, CRUD, examples, pronunciation, favorites, learned status, review counts, and progress. Vocabulary IDs distinguish private entries from bundled words, even when their spelling matches.
- Flashcard decks/cards support CRUD; deck generation includes all visible vocabulary. Due reviews are returned in stable cursor pages (50 by default, maximum 100), and server review records spaced-repetition intervals, ease, repetitions, and due dates.
- Quiz attempts are scored server-side and stored with answers. TOEIC remains English-only.
- Signed-in learners can create private quizzes in their enrolled language and select among available quizzes.
- Sessions, goals, streak, weekly/monthly study time, vocabulary counts, quiz averages, and TOEIC statistics are stored/calculated server-side.
- Existing browser progress can be imported once per account. The import maps terms to catalog vocabulary and transfers supported progress/sessions; it does not silently merge or overwrite account data.

### AI, notifications, and free access

- The assistant calls a server-side OpenAI-compatible provider and has explicit configured/unconfigured/error states. No API key means `AI_NOT_CONFIGURED`; there is no generated fallback pretending to be a real answer.
- In-app notification records and user notification preferences are modeled and API operations exist.
- The settings page states that core learning features are free and has no Premium plan, paywall, or upgrade flow. No billing provider or payment transaction is connected or simulated.

## Current content and UX limitations

- Seeded curated language-learning material is English only. Other languages can be enrolled and users can add their own vocabulary, but no non-English lesson, translation, or quiz catalog is claimed to exist.
- TOEIC and the supplied English grammar/business material remain English-specific.
- Listening is not an operational course: no licensed audio, transcript catalog, or listening-question data was supplied.
- AI and password-reset email require external provider credentials. Email verification and email-change workflows are not implemented.
- Notification preferences are persisted, but there is no scheduled reminder/email/push delivery service.
- The legacy anonymous workspace still uses browser `localStorage` and retains its English sample vocabulary for compatibility. Authenticated account learning reads/writes use the backend; anonymous/local state is not server persistence and must not be described as multi-user account data.
- The dashboard's word of the day is bundled content for anonymous use; authenticated accounts receive a word from their server-visible vocabulary. This is not a complete or rotating multilingual word-of-the-day catalog.
- Automated responsive screenshot tests and full browser-driven registration/login plus authenticated CRUD workflows are not present. The manual mobile route sweep is not a substitute for those automated end-to-end tests.

## Database design

The Prisma schema currently contains 32 models, including lexical senses, CEFR classifications, domain taxonomy and sense assignments, exam tags, and classification/import checkpoints in addition to account and learning records. Composite relations and indexes scope progress and learning records to `(userId, languageCode)`. The schema uses PostgreSQL, UUID identifiers, Unicode-capable text fields, explicit pronunciation scheme enums, and cascading user cleanup. Seven migration directories are present: the six previously applied migrations remain intact, and the post-sprint stability migration is additive and was not applied during this pass. Its live migration status was not rechecked.

## API coverage

The `/api/v1` API includes authentication/recovery, profile/preferences, session and account management, language catalog/enrollment, vocabulary CRUD/progress, flashcard/deck CRUD and review, quizzes/attempts, goals, learning sessions/statistics, notification reads/preferences, and assistant chat. History/list endpoints for sessions, quiz attempts, notifications, decks, and deck cards are bounded and paginated; due flashcards use cursor pagination. `GET /healthz` executes a database query.

Endpoint methods, request shapes, response conventions, authentication requirements, error envelope, and Windows test commands are documented in [docs/release-readiness.md](./docs/release-readiness.md).

## Controlled improvement sprint follow-up

- Authenticated `LearningStore` startup now requests `/users/me` once, loads only the first 50 recent sessions, and no longer downloads all vocabulary pages or quiz attempts. The dashboard still requests its single 100-item vocabulary page for its word-of-the-day selection. Based on the existing 10,005-word catalog and 100-item page size, the previous store loop made 101 serial vocabulary requests; the new store loop makes none (and removes one duplicate enrollment and one full quiz-history request). This is a code-path count, not a network benchmark.
- Opening Flashcards no longer fetches an unrelated first 100 vocabulary records. It loads a first due-card page and fetches additional due cards through a stable seek cursor, avoiding page skips as reviewed cards leave the due set.
- Session history, quiz attempts, notifications, deck lists, and deck cards use a default page size of 50 (maximum 100), stable sort tie-breakers, and pagination totals. The Insights calendar requests only the pages for its selected date range. Existing list array fields remain intact.
- Statistics aggregate monthly study time and quiz metrics in PostgreSQL and fetch only recent quiz details; streak calculations read distinct active dates rather than every session row. Monthly study time now includes the full current month rather than only the recent week.
- Production refresh cookies default to `Secure`; explicitly disabling that flag in production is rejected. Express trusts no proxy hops by default; `TRUST_PROXY_HOPS` must be set to the exact controlled deployment topology. Refresh-token rotation uses an atomic compare-and-swap. A failed logout leaves the local account state visible with a clear retry message rather than claiming sign-out succeeded.
- The post-sprint stability pass adds one additive migration: nullable `AuthSession.sessionSecretHash`, a previous-refresh-hash array for logout/rotation races, nullable `VocabularyProgress.learnedAt`, and an index for daily learned-word counts. This pass did not apply the migration. It adds no destructive statements and does not backfill or overwrite user records. The workspace's previous database check found six applied migrations; current live migration status was not rechecked.
- Logout now identifies new refresh cookies by stable session ID plus a verified secret; legacy refresh hashes are retained on rotation so logout can revoke the matching session after an overlapping refresh. Other sessions are not revoked.
- Daily vocabulary goals count only transitions to learned using `learnedAt`; existing `lastReviewedAt` values are not misrepresented as first-time learning. Statistics use the caller's IANA time zone for date boundaries, handle DST, and count saved quiz attempts (plus TOEIC sessions) rather than relying on a separate quiz-session write.
- Authenticated notification state is cleared on account changes; responses are owner-scoped and ignored after logout/account switching. The notification menu loads pages and tracks total unread items. Insights no longer substitutes local browser sessions for account history when account requests are pending or fail.
- Session, quiz-attempt, notification, vocabulary, deck, and deck-card pages reject unsafe page numbers and avoid querying out-of-range data. Existing list resource fields and metadata remain; `unread=false` now explicitly means read notifications. Previous refresh-token hashes are retained only when upgrading a legacy token, avoiding unbounded array growth during later versioned-token rotations.

## Native Windows setup and automation

- PostgreSQL runs as the existing Windows service `postgresql-x64-18`; the application connects to it through private values in `backend/.env`. The report and runbook do not expose credentials.
- `backend/scripts/deploy-local.ps1` validates that the local environment file defines separate migration and application URLs, runs `npx prisma migrate deploy`, then `npm run db:seed`. The seed uses Prisma upserts; the script does not reset or drop a database.
- Start the API with `npm run dev` from `backend`; start Vite with `npm run dev -- --host 127.0.0.1 --port 3000` from `frontend`. Vite proxies `/api` to the API on port 4000.
- `backend/.env.example` and the root `.env.example` contain placeholders only. Keep real local `.env` files private.
- GitHub Actions workflows remain for frontend checks and backend checks with a PostgreSQL service. There is no container publishing workflow in the current project; Docker deployment is deferred.
- Frontend build/test tooling is Vite 8 and Vitest 5; CI uses Node 22. A frontend TypeScript check is also part of CI.

## Verification actually run

The table below records the prior sprint and must not be read as a claim that those checks were repeated during this stability pass. Current post-fix checks are listed separately.

### Post-sprint stability pass

| Check | Result |
|---|---|
| Frontend Vitest | Passed: 11 files, 29 tests |
| Frontend TypeScript (`npx tsc --noEmit`) | Passed |
| Frontend ESLint | Passed |
| Frontend production build | Passed |
| Backend Vitest | Passed: 5 files, 41 tests |
| Backend TypeScript build | Passed |
| Prisma schema validation | Passed |
| Prisma client runtime | Prisma `$connect` passed against the configured PostgreSQL instance; no SQL write or migration was run |
| Prisma migration status | Not rechecked. This pass did not apply the stability migration; the previous check found six applied migrations |
| Database-backed integration tests and authenticated browser workflows | Not run |
| Git status/diff | Unavailable: no Git metadata or executable was found |

Standard client generation initially could not replace the query-engine DLL because the existing backend process held it open (`EPERM`). A normal Prisma client was then generated to a temporary output, its non-engine artifacts were copied while preserving the locked DLL, and Prisma `$connect` succeeded. An intermediate `--no-engine` generation was not runtime-compatible and was replaced before completion. Temporary generated files were removed.

### Prior sprint

| Check | Result |
|---|---|
| Frontend ESLint | Passed |
| Frontend TypeScript check (`npx tsc --noEmit`) | Passed |
| Frontend Vitest (current sprint) | 8 files, 25 tests passed |
| Frontend production build (Vite 8.3.8) | Passed |
| Backend TypeScript build | Passed |
| Backend Vitest (current sprint) | 5 files, 33 tests passed |
| Prisma schema validation | Passed |
| Prisma migration status | Passed: six migrations found; database up to date; no migration applied in this sprint |
| Prisma client generation | Passed |
| Integration test TypeScript type-check | Passed |
| Backend full `npm audit` | 0 vulnerabilities |
| Frontend full `npm audit` | 0 vulnerabilities |
| Backend `npm ci` | Passed |
| Frontend `npm ci` | Blocked by Windows `EPERM` unlink of an esbuild executable while a Vite dev-server process was active; dependencies were restored with `npm install` and all final frontend checks passed |
| Local PostgreSQL setup | Passed: `votoi` database and least-privilege roles provisioned; migrations applied and seed completed |
| PostgreSQL integration test execution | Not run in this sprint: `TEST_DATABASE_URL` was not configured; no integration test was pointed at the existing `votoi` database. A previous documented run used the separate disposable `votoi_test` database. |
| Backend health endpoint | Current native smoke test passed: `GET /healthz` returned HTTP 200 and `{"status":"ok"}` with a database query |
| Frontend/backend local availability | Current native smoke test passed: Vite and API returned HTTP 200; both test servers were stopped afterward |
| Responsive route/navigation check | Passed manually: 16 routes at 390px with no horizontal document overflow; mobile navigation and desktop collapse worked |
| Native Windows frontend/API startup | Passed this pass: API started via `npm run dev`, database-backed `/healthz` returned `ok`, Vite returned HTTP 200; no migrations or seed were run |
| Registration/login and authenticated CRUD through a browser | Not verified end-to-end; automated backend/API tests passed |
| Database persistence after a PostgreSQL or API restart | Not verified in this documentation/workflow pass; no restart was performed |
| GitHub Actions CI | Not run in this local verification pass |
| Git history availability | No `.git` directory is present in the workspace, its checked parent directories, or the sibling `votoi.tar` archive; Git is not available on `PATH` or in checked standard install paths. The workspace appears to be archive-extracted rather than a Git clone, so commits and a Git diff cannot be inspected here |

The integration test was run against `votoi_test`, not the user's `votoi` database. No destructive reset or deletion of existing data or volumes was performed.

## Required next steps before production

1. For the requested non-Docker local workflow, follow [docs/release-readiness.md](./docs/release-readiness.md) to run the application against the existing PostgreSQL service without exposing or replacing local credentials.
2. Complete a browser-driven registration/login and authenticated vocabulary, flashcard, quiz, and progress persistence pass; separately verify database restart retention if desired.
3. Configure and verify a real Resend sender/key before enabling password reset; configure and verify the chosen AI provider/key before enabling AI responses.
4. Add reviewed/licensed learning content and exercises for each language before presenting those languages as content-complete.
5. Keep all VOTOI core learning features free. Clearly disclose any optional external provider charges; do not add subscription or payment gates.
6. Perform deployment-specific security, privacy, backup/restore, monitoring, CI, and browser-driven E2E reviews before any public deployment.

## Files changed in the backend, integration, and release-completion work

### Backend and database

- `backend/src/app.ts`
- `backend/src/config/env.ts`
- `backend/src/routes/auth.ts`
- `backend/src/routes/assistant.ts`
- `backend/src/routes/flashcards.ts`
- `backend/src/routes/learning.ts`
- `backend/src/routes/notifications.ts`
- `backend/src/routes/quizzes.ts`
- `backend/src/routes/vocabulary.ts`
- `backend/src/services/email.ts`
- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/20250615000000_password_reset/migration.sql`
- `backend/test/api.test.ts`
- `backend/test/integration/setup.ts`
- `backend/test/integration/learning-flow.test.ts`
- `backend/vitest.integration.config.ts`
- `backend/vitest.config.ts`
- `backend/package.json`
- `backend/package-lock.json`
- `backend/.env.example`

### Frontend

- `frontend/src/App.tsx`
- `frontend/src/App.test.tsx`
- `frontend/src/main.tsx`
- `frontend/src/index.css`
- `frontend/index.html`
- `frontend/tailwind.config.cjs`
- `frontend/src/components/Sidebar.tsx`
- `frontend/src/components/TopNav.tsx`
- `frontend/src/components/LanguageContentNotice.tsx`
- `frontend/src/components/ActivityChart.tsx`
- `frontend/src/components/DashboardCard.tsx`
- `frontend/src/components/RecentActivity.tsx`
- `frontend/src/components/FeaturedLesson.tsx`
- `frontend/src/components/WordOfDay.tsx`
- `frontend/src/components/ui/Button.tsx`
- `frontend/src/components/ui/Badge.tsx`
- `frontend/src/components/ui/Card.tsx`
- `frontend/src/components/ui/Dialog.tsx`
- `frontend/src/components/ui/EmptyState.tsx`
- `frontend/src/components/ui/ErrorState.tsx`
- `frontend/src/components/ui/FormField.tsx`
- `frontend/src/components/ui/LevelBadge.tsx`
- `frontend/src/components/ui/LoadingState.tsx`
- `frontend/src/components/ui/PageHeader.tsx`
- `frontend/src/components/ui/ProgressBar.tsx`
- `frontend/src/components/ui/SegmentedTabs.tsx`
- `frontend/src/components/ui/StatusMessage.tsx`
- `frontend/src/data/LearningStore.tsx`
- `frontend/src/data/languageContent.ts`
- `frontend/src/pages/Dashboard.tsx`
- `frontend/src/pages/Dashboard.test.tsx`
- `frontend/src/pages/LearningPages.test.tsx`
- `frontend/src/App.test.tsx`
- `frontend/src/pages/VocabularyPage.tsx`
- `frontend/src/pages/VocabularyPage.test.tsx`
- `frontend/src/pages/AssistantPage.tsx`
- `frontend/src/pages/AuthPage.tsx`
- `frontend/src/pages/PasswordRecoveryPage.tsx`
- `frontend/src/pages/FlashcardsPage.tsx`
- `frontend/src/pages/InsightsPage.tsx`
- `frontend/src/pages/ListeningPage.tsx`
- `frontend/src/pages/SettingsPage.tsx`
- `frontend/src/pages/QuizPage.tsx`
- `frontend/src/pages/QuizCreation.test.tsx`
- `frontend/package.json`
- `frontend/package-lock.json`

### Deployment and documentation

- `.env.example`
- `.github/workflows/frontend-ci.yml`
- `.github/workflows/backend-ci.yml`
- `docs/release-readiness.md`
- `PRODUCT_COMPLETION_REPORT.md`
- `backend/scripts/bootstrap-local-db.sql`
- `backend/scripts/deploy-local.ps1`
