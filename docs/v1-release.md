# VOTOI v1.0.0 release verification

## Product and interface

The Vietnamese interface covers English and Simplified Mandarin. The Concept 3 design guided the new navigation, mascot, daily-goal dashboard, study cards, dictionary, saved vocabulary, quiz flow, flashcards, calendar, achievements, statistics, profile, settings and authentication screens. Guest progress is stored in the browser. Signed-in progress belongs to the account and active learning language. Goals, streaks and the review queue reflect activity.

The release removes the assistant, listening and standalone TOEIC workspaces from navigation, along with unsupported language choices. Existing user records and historical learning activity are preserved. Speech playback uses the browser and depends on installed voices. Password recovery requires a configured delivery provider and the frontend recovery flag.

## Verification

- Captured 14 routes in local Edge at 1440×960, 820×1080 and 390×844. All 42 captures passed the heading and horizontal-overflow checks after a tablet dictionary layout fix. [Desktop dashboard](visual-qa/desktop-dashboard.png), [tablet dictionary](visual-qa/tablet-dictionary.png), [mobile dashboard](visual-qa/mobile-dashboard.png), [mobile login](visual-qa/mobile-login.png).
- The frontend production build, TypeScript check and ESLint passed. All 25 frontend tests passed.
- The backend TypeScript production build and 41 unit/API tests passed. The PostgreSQL integration scenario passed on the disposable `votoi_test` database.
- Local browser testing exercised registration, saving a dictionary word, generating a deck, flipping and grading a card, submitting a quiz, switching to Mandarin, repeating the dictionary, deck and quiz flows in Mandarin, then logout and login with the language preference restored. PostgreSQL showed one quiz attempt, one flashcard progress row and one vocabulary progress row in each language for that learner. [Signed-in Mandarin dictionary](visual-qa/mandarin-dictionary.png).

## English dictionary

20,000 public English headwords. The import preserved 10,005 existing words and added 9,995 after the dry run. A repeat run inserted zero. All words have Vietnamese meanings and part of speech. 17,545 have IPA, 13,368 have multiple senses, 6,758 have CEFR classifications and five have examples. The catalog contains 44,098 senses and zero duplicate normalized headwords. English translations in the upstream thichhoc-dict data are machine-generated and editorial review is outstanding. See [attribution](../DATA_ATTRIBUTION.md) and [data sources](../DATA_SOURCES.md).

## Mandarin dictionary

147 headwords have Simplified Chinese, Pinyin with tone marks, Vietnamese meanings, traditional spelling and HSK 2.0 levels. There are 221 senses, 45 multisense words and 43 examples. The importer previewed 147 additions against the empty Mandarin catalog. It applied in a single transaction and a second application added zero. A four-question published vocabulary quiz and a 12-word guest starter set use the same catalog. See the [sources, hashes and license information](../DATA_SOURCES.md#mandarin-v100-release-catalog).

## Database, security and performance

The developer database was backed up with pg_dump and its archive contents verified before migration. Ten Prisma migrations are applied. The release migrations added session and learning timestamps, a compatibility marker, ordering indexes and PostgreSQL trigram indexes for dictionary lookup. The test database upgraded from the first two migrations. The [index rollback SQL](../backend/scripts/rollback-dictionary-indexes.sql) covers the two index migrations. Full rollback of schema and data requires a pre-release backup. A full restore rehearsal is outstanding.

Access tokens reference revocable database sessions. Refreshes rotate the cookie and concurrent browser tabs coordinate renewal. Registration writes atomically, password changes revoke sessions, and production configuration enforces HTTPS and secure cookies. Account data is scoped by user and language. Quizzes record results and activity together, and card reviews check the expected review version. Search runs on the server with pagination and indexed matching. The frontend serves bundled assets locally.

## Environment

Verification used local PostgreSQL and local browsers. Production TLS, secret injection, the reverse proxy, backups and email delivery require checks in the target environment. No cloud infrastructure was provisioned.
