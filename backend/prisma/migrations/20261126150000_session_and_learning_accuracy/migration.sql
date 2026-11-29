ALTER TABLE "AuthSession"
ADD COLUMN "sessionSecretHash" TEXT,
ADD COLUMN "previousRefreshTokenHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE UNIQUE INDEX "AuthSession_sessionSecretHash_key" ON "AuthSession"("sessionSecretHash");

ALTER TABLE "VocabularyProgress"
ADD COLUMN "learnedAt" TIMESTAMP(3);

CREATE INDEX "VocabularyProgress_user_lang_learned_at_idx"
ON "VocabularyProgress"("userId", "languageCode", "isLearned", "learnedAt");
