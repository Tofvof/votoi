# VOTOI local deployment and end-to-end verification

> Historical verification. See the [v1.0.0 release report](v1-release.md) for current results.


## Verification status

The prior sprint verified frontend lint/TypeScript, 25 frontend tests, frontend production build, backend TypeScript build, 33 backend unit/API tests, Prisma validation, and native Windows startup. Those are historical results, not checks rerun by this stability pass.

This stability pass adds one additive Prisma migration for session-bound refresh-token revocation and an explicit `learnedAt` timestamp. This pass did **not** apply the migration, run a seed, or write database data. A Prisma `$connect` to the configured PostgreSQL instance succeeded; no SQL query or migration-status check was performed. The prior workspace check found six applied migrations; if that live state is unchanged, the new migration will be the seventh.

The application is intended to run natively on Windows with the existing PostgreSQL service; no container runtime is required or used. The PostgreSQL integration suite was not run in this sprint because `TEST_DATABASE_URL` was not configured; it was not pointed at the existing `votoi` database. Browser-driven registration/login and authenticated CRUD workflows also remain unverified end-to-end.

## Windows 11 prerequisites

1. PostgreSQL 18.7 is installed and running as the Windows service `postgresql-x64-18`.
2. Node.js and npm are installed; open PowerShell in the repository.
3. The local `backend/.env` already contains private app and migration connection strings. Do not print, replace, or commit this file. PostgreSQL authentication was set up locally; no credentials need to be pasted into chat.

## Create a local environment file

The local backend environment file has already been created. If it is missing, stop and configure it from `backend/.env.example` using private credentials; never overwrite an existing `.env`, print secrets, or commit credentials. Optional email and AI provider credentials may remain unset; those features report that they are not configured rather than simulating success.

## Start the existing local stack

The current source schema requires the new additive migration before starting the updated backend. After confirming that the private backend environment points to the intended local database and checking its migration status, run `npm run db:generate` and `npm run db:deploy` from `backend`; this stability pass did **not** run either against the existing database. Do not run `db:seed`, reset, or any database setup against a database containing data unless separately reviewed. Do not apply this migration to production without its own approval and deployment plan.

In the first PowerShell window, start the API:

```powershell
Set-Location 'C:\Users\VincentNguyen\Project\VoToi\votoi\backend'
npm run dev
```

Run the schema-generation and migration commands above first if this source update has not yet been applied locally.

In a second PowerShell window, start the Vite frontend:

```powershell
Set-Location 'C:\Users\VincentNguyen\Project\VoToi\votoi\frontend'
npm run dev -- --host 127.0.0.1 --port 3000
```

Open <http://127.0.0.1:3000>. The API listens on port 4000; PostgreSQL remains the already-installed local service on port 5432. No Docker commands are needed.

`backend/.env` must already be configured privately. Development defaults to an insecure refresh cookie for local HTTP; production defaults `COOKIE_SECURE` to true and rejects an explicit `COOKIE_SECURE=false`. The API trusts no proxy headers by default (`TRUST_PROXY_HOPS=0`). When deployed behind a reverse proxy, set that value only to the exact number of controlled proxy hops and prevent direct public access to the API port; the trusted proxy must overwrite forwarded headers.

## Health and database checks

```powershell
Invoke-RestMethod http://127.0.0.1:4000/healthz
curl.exe --silent --show-error --output NUL --write-out 'Frontend HTTP: %{http_code}\n' http://127.0.0.1:3000/
```

The API `/healthz` executes a database query, so an `ok` response verifies API-to-PostgreSQL connectivity. The frontend check only verifies that Vite serves the application.

## End-to-end workflow

Use a unique email address you control for local testing.

1. **Register and log in**
   - Open `http://127.0.0.1:3000`, register with a name, valid email, password of at least 10 characters, and a native language.
   - Confirm the account opens in English (the default enrolled target language), then log out and log back in.
   - Reload the page. The refresh cookie should restore the session without storing the refresh token in browser JavaScript storage.
2. **Vocabulary CRUD and language isolation**
   - In Vocabulary, create a unique English word with meaning, definition, and optional example; search for it; mark it learned and favorite; reload and confirm it persists.
   - Edit or delete a personal vocabulary word from its detail panel. Confirming deletion also removes linked flashcards and their review history.
   - Non-English choices are labeled “content unavailable”; the application currently has no verified non-English curriculum. Users may still enroll and create their own Unicode vocabulary.
   - Add a second account and verify the first account's private word is not visible to it.
3. **Flashcards**
   - Open Flashcards while signed in. If the account has vocabulary, generate/use the “Vocabulary review” deck and review a due card.
   - Verify the review is saved, the card's due state changes, and the dashboard/session history updates after reload.
4. **Quizzes and progress**
   - Complete an English vocabulary/grammar quiz and submit it. Confirm the saved score appears in quiz history and Statistics.
   - While signed in, create a quiz with a prompt, at least two answer options, and a selected correct option. Save and start it, submit an answer, and confirm the result is stored. Use the quiz selector to revisit it.
   - Record a study session and confirm weekly activity, streak, and language-specific statistics reflect it.
   - TOEIC is English-only; do not expect TOEIC quizzes for other languages.
5. **Account settings**
   - Update profile, learning goals, preferences, and notification preferences. Verify the values remain after logout/login.
   - Review active sessions and revoke a non-current session if testing with multiple browsers.
   - Password recovery requires a configured Resend API key and verified sender; without them the endpoint intentionally returns `EMAIL_NOT_CONFIGURED`.
6. **Optional integrations**
   - With no `OPENAI_API_KEY`, the assistant should report `AI_NOT_CONFIGURED`; it must not return a fabricated answer.
   - Core learning features are free. No payment provider, premium tier, or payment transaction is connected or simulated.

## API-level CRUD and persistence checks

After registering in the UI, set the same account email and password below. The password is read without echoing:

```powershell
$apiBase = 'http://localhost:4000/api/v1'
$email = Read-Host 'Account email'
$securePassword = Read-Host 'Account password' -AsSecureString
$password = [System.Net.NetworkCredential]::new('', $securePassword).Password
$loginBody = @{ email = $email; password = $password } | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri "$apiBase/auth/login" -ContentType 'application/json' -Body $loginBody
$headers = @{ Authorization = "Bearer $($login.accessToken)" }
```

Create, update, retrieve, and mark a word learned:

```powershell
$word = "local-check-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$createBody = @{
  languageCode = 'en'; word = $word; meaning = 'local persistence check'
  meaningLanguageCode = 'vi'; definition = 'Created during local verification'
  category = 'Local QA'; level = 'Beginner'
} | ConvertTo-Json
$created = Invoke-RestMethod -Method Post -Uri "$apiBase/vocabulary" -Headers $headers -ContentType 'application/json' -Body $createBody
$vocabularyId = $created.item.id
$patchBody = @{ definition = 'Updated and persisted'; category = 'Verified' } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri "$apiBase/vocabulary/$vocabularyId" -Headers $headers -ContentType 'application/json' -Body $patchBody
Invoke-RestMethod -Uri "$apiBase/vocabulary/$vocabularyId`?languageCode=en" -Headers $headers
$progressBody = @{ isLearned = $true; isFavorite = $true } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri "$apiBase/vocabulary/$vocabularyId/progress?languageCode=en" -Headers $headers -ContentType 'application/json' -Body $progressBody
```

Generate and review a vocabulary deck:

```powershell
$deck = Invoke-RestMethod -Method Post -Uri "$apiBase/languages/en/decks/from-vocabulary" -Headers $headers
$due = Invoke-RestMethod -Uri "$apiBase/languages/en/flashcards/due?limit=100" -Headers $headers
$card = $due.cards | Where-Object { $_.vocabularyItemId -eq $vocabularyId } | Select-Object -First 1
while (-not $card -and $due.nextCursor) {
  $cursor = [uri]::EscapeDataString($due.nextCursor)
  $due = Invoke-RestMethod -Uri "$apiBase/languages/en/flashcards/due?limit=100&cursor=$cursor" -Headers $headers
  $card = $due.cards | Where-Object { $_.vocabularyItemId -eq $vocabularyId } | Select-Object -First 1
}
if (-not $card) { throw 'No due card for the test word was returned.' }
$reviewBody = @{ languageCode = 'en'; known = $true } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$apiBase/flashcards/$($card.id)/review" -Headers $headers -ContentType 'application/json' -Body $reviewBody
```

Submit a quiz attempt (option zero is a valid choice, though not necessarily correct):

```powershell
$quizList = Invoke-RestMethod -Uri "$apiBase/languages/en/quizzes" -Headers $headers
$quizSummary = $quizList.quizzes | Where-Object { $_.category -ne 'TOEIC' } | Select-Object -First 1
if (-not $quizSummary) { throw 'No seeded non-TOEIC quiz was returned.' }
$quiz = Invoke-RestMethod -Uri "$apiBase/quizzes/$($quizSummary.id)" -Headers $headers
$answers = @($quiz.quiz.questions | ForEach-Object { @{ questionId = $_.id; selectedOption = 0 } })
$attemptBody = @{ answers = $answers } | ConvertTo-Json -Depth 8
Invoke-RestMethod -Method Post -Uri "$apiBase/quizzes/$($quizSummary.id)/attempts" -Headers $headers -ContentType 'application/json' -Body $attemptBody
```

Record and inspect a learning session:

```powershell
$sessionBody = @{ activity = 'VOCABULARY'; durationSec = 120; score = 100 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$apiBase/languages/en/sessions" -Headers $headers -ContentType 'application/json' -Body $sessionBody
Invoke-RestMethod -Uri "$apiBase/languages/en/statistics" -Headers $headers
```

To delete the test word after completing the persistence check:

```powershell
Invoke-RestMethod -Method Delete -Uri "$apiBase/vocabulary/$vocabularyId" -Headers $headers
```

## Safe persistence check after an API restart

This checks that learning data remains in PostgreSQL when the API process restarts. It does not restart PostgreSQL or alter its data.

1. Use the API-level CRUD steps above to create a unique vocabulary item and keep its ID.
2. Stop only the API dev process with `Ctrl+C` in its PowerShell window; do not stop or modify PostgreSQL.
3. Restart the API using `Set-Location 'C:\Users\VincentNguyen\Project\VoToi\votoi\backend'; npm run dev`.
4. Log in again using the API-level commands above, retrieve the same vocabulary item, and confirm its content and progress are still present.

This check is non-destructive. Do not delete the test word until after verifying it. A PostgreSQL-service restart requires separate Windows service privileges and is not included in the verification performed here.

## API reference

All API routes use `/api/v1`. Except registration/login, password recovery, refresh/logout, and health, routes require `Authorization: Bearer <accessToken>`. The refresh token is an HttpOnly cookie. Successful JSON responses wrap common resources as `{ user }`, `{ item }`, `{ deck }`, `{ attempt }`, `{ sessions }`, etc.; paginated list responses retain their resource array and add `{ pagination: { page, limit, total, pageCount } }`. `204` responses have no body. Validation and application errors use:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {},
    "requestId": "..."
  }
}
```

| Method and path | Purpose / body |
|---|---|
| `GET /healthz` | Database-backed API health check; returns `{ "status": "ok" }`. |
| `POST /auth/register` | `{ name, email, password, nativeLanguageCode? }`; returns `{ user, accessToken }` and sets refresh cookie. |
| `POST /auth/login` | `{ email, password }`; returns `{ user, accessToken }` and sets refresh cookie. |
| `POST /auth/refresh` | Rotates the HttpOnly refresh cookie and returns `{ accessToken }`. |
| `POST /auth/logout` | Revokes the refresh session and clears cookie; `204`. |
| `GET /auth/me` | Current authenticated account. |
| `POST /auth/forgot-password` | `{ email }`; `202` generic response when configured; `503 EMAIL_NOT_CONFIGURED` if delivery is unavailable. |
| `POST /auth/reset-password` | `{ token, newPassword }`; consumes a single-use token and revokes sessions; `204`. |
| `GET /users/me` | Account, profile, preferences, notification settings, import marker, and active enrollments. |
| `PATCH /users/me/profile` | `{ fullName?, username?, avatarUrl? }`; returns `{ profile }`. |
| `PATCH /users/me/preferences` | Native/active/interface language, daily goals, theme, and topics; returns `{ preferences }`. |
| `POST /users/me/import-local` | One-time browser-workspace import; returns imported vocabulary-progress/session counts. |
| `GET /users/me/sessions`, `DELETE /users/me/sessions/:id` | List/revoke the caller's active refresh sessions. |
| `PATCH /users/me/password` | `{ currentPassword, newPassword }`; updates hash and revokes sessions; `204`. |
| `DELETE /users/me` | `{ password, confirmation: "DELETE" }`; deletes the authenticated account and cascaded data; `204`. |
| `GET /languages` | Supported language catalog and content availability. |
| `GET /languages/mine` | Caller’s active language enrollments. |
| `POST /languages/mine` | `{ languageCode, level?, activate? }`; enrolls/reactivates a language and optionally activates it. |
| `DELETE /languages/mine/:languageCode` | Archives an enrollment; cannot remove the last language. |
| `GET /vocabulary?languageCode=...&search=&category=&level=&status=&favorite=&page=&limit=` | Caller-visible catalog and private vocabulary, with caller progress and available categories. |
| `POST /vocabulary` | Creates private vocabulary with writing/pronunciation/example fields; returns `{ item }`. |
| `GET /vocabulary/:id?languageCode=...` | Retrieves an item visible to the caller. |
| `PATCH /vocabulary/:id` / `DELETE /vocabulary/:id` | Updates/deletes only caller-owned vocabulary. |
| `PATCH /vocabulary/:id/progress?languageCode=...` | `{ isLearned?, isFavorite?, reviewed? }`; scoped to caller and enrolled language. |
| `GET /languages/:languageCode/decks?page=&limit=` | Caller-owned decks; page defaults to 1, limit defaults to 50 and is capped at 100. |
| `POST /decks` | `{ languageCode, title, description? }`; creates an owned deck. |
| `POST /languages/:languageCode/decks/from-vocabulary` | Idempotently syncs all visible vocabulary terms into “Vocabulary review”. |
| `GET /decks/:deckId?page=&limit=` | Owned deck with one card page; pagination metadata is returned alongside `{ deck }`. |
| `PATCH/DELETE /decks/:deckId` | Update/delete an owned deck; patch `{ title?, description? }`. |
| `POST /decks/:deckId/cards` | `{ front, back, vocabularyItemId? }`; creates an owned card. |
| `PATCH/DELETE /flashcards/:id` | Updates/deletes a card in a caller-owned deck. |
| `GET /languages/:languageCode/flashcards/due?limit=&cursor=` | Returns up to 50 due cards by default (max 100) and `nextCursor`; continue with that cursor. Cursor pagination remains stable as reviewed cards leave the due set. |
| `POST /flashcards/:id/review` | `{ languageCode, known }`; persists spaced-repetition schedule. |
| `GET /languages/:languageCode/quizzes` | Published quizzes and caller-owned quizzes, optionally filtered by `category` and `difficulty`. |
| `GET /quizzes/:id` | Quiz/questions without correct answers. |
| `POST /quizzes` | Creates a private language-scoped quiz; `{ languageCode, title, description?, category, difficulty?, questions: [{ prompt, options, correctOption, explanation?, points? }] }`. |
| `POST /quizzes/:id/attempts` | `{ answers: [{ questionId, selectedOption }], startedAt? }`; server scores and saves answers. |
| `GET /languages/:languageCode/quiz-attempts?page=&limit=` | Caller’s attempts; page defaults to 1 and limit defaults to 50 (max 100), with pagination metadata. |
| `GET /languages/:languageCode/sessions?from=&to=&page=&limit=` | Read date-filtered, language-scoped sessions; page defaults to 1 and limit defaults to 50 (max 100), with pagination metadata. |
| `POST /languages/:languageCode/sessions` | Create a session; body `{ activity, startedAt?, endedAt?, durationSec?, score? }`. |
| `GET/POST /languages/:languageCode/goals`, `PATCH /goals/:id` | Read/create/update caller goals. |
| `GET /languages/:languageCode/statistics?timeZone=<IANA zone>` | Server-derived vocabulary counts, newly learned words for the caller's current local day (`wordsLearnedToday` and `todayDate`), today/month study time, current/best streak, quiz-attempt aggregates, weekly activity, and TOEIC statistics. `timeZone` defaults to UTC for older clients and invalid IANA zones are rejected. Day boundaries account for daylight-saving changes. |
| `GET /notifications?unread=&page=&limit=` | Caller-scoped notifications; `unread=true` filters unread and `unread=false` filters read items. Page defaults to 1 and limit defaults to 50 (max 100), with pagination metadata. Out-of-range pages return an empty resource list without an oversized database offset. |
| `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | Caller-scoped in-app notification acknowledgements. |
| `GET/PATCH /notification-preferences` | Read/update reminder, report, achievement, email, and reminder-time preferences. |
| `POST /assistant/languages/:languageCode/chat` | `{ mode?, message, history? }`; calls configured OpenAI-compatible provider or returns explicit `AI_NOT_CONFIGURED`. |

TOEIC data/session handling is English-only. Private resource queries are scoped to the authenticated user; learning records are additionally scoped to language enrollment. Public seeded vocabulary and quizzes may be read by enrolled users but are not editable by them.

Refresh tokens issued before the migration remain usable. On their first successful refresh, they are upgraded to a versioned cookie bound to the existing `AuthSession` ID. The migration retains previous token hashes so logout can revoke the same session if refresh rotated its cookie concurrently. New logout queries target only that session ID and its verified stable secret; logout does not revoke other devices. `learnedAt` is set only when a word transitions to learned, cleared when it is marked unlearned, and is intentionally not backfilled from `lastReviewedAt` because review timestamps cannot reliably distinguish first-time learning from later reviews.

## Build and test commands

```powershell
Set-Location 'C:\Users\VincentNguyen\Project\VoToi\votoi\frontend'
npm run lint
npx tsc --noEmit
npm test
npm run build

Set-Location 'C:\Users\VincentNguyen\Project\VoToi\votoi\backend'
npx prisma validate
npm run build
npm test
```

The backend reads its private local environment configuration. To rerun integration tests, configure `TEST_DATABASE_URL` privately for the disposable `votoi_test` database before running `npm run test:integration`. Never put a real password in this document or point the integration suite at `votoi` or any database containing irreplaceable data.
