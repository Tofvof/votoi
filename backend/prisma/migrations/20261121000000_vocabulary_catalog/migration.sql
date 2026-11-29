-- Add public catalog provenance, per-sense translations, and resumable import state.
ALTER TABLE "VocabularyItem"
  ADD COLUMN "sourceKey" TEXT,
  ADD COLUMN "topics" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "topicSources" JSONB,
  ADD COLUMN "frequencyRank" INTEGER,
  ADD COLUMN "frequencySourceName" TEXT,
  ADD COLUMN "frequencySourceUrl" TEXT;

CREATE UNIQUE INDEX "VocabularyItem_sourceKey_key"
  ON "VocabularyItem"("sourceKey");

CREATE INDEX "VocabularyItem_languageCode_category_idx"
  ON "VocabularyItem"("languageCode", "category");

CREATE UNIQUE INDEX "VocabularyItem_public_languageCode_normalizedWord_key"
  ON "VocabularyItem"("languageCode", "normalizedWord")
  WHERE "ownerId" IS NULL;

CREATE TABLE "VocabularySense" (
  "id" UUID NOT NULL,
  "vocabularyItemId" UUID NOT NULL,
  "sourceEntryId" TEXT NOT NULL,
  "senseIndex" INTEGER NOT NULL,
  "partOfSpeech" TEXT,
  "translation" TEXT NOT NULL,
  "englishGloss" TEXT,
  "exampleSentence" TEXT,
  "exampleTranslation" TEXT,
  "sourceName" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "sourceVersion" TEXT NOT NULL,
  "sourceLicense" TEXT NOT NULL,
  "translationProvider" TEXT,
  "translationStatus" TEXT NOT NULL,
  "reviewStatus" TEXT NOT NULL,
  "sourceMetadata" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "VocabularySense_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VocabularySense_vocabularyItemId_sourceEntryId_senseIndex_key"
  ON "VocabularySense"("vocabularyItemId", "sourceEntryId", "senseIndex");

CREATE INDEX "VocabularySense_vocabularyItemId_sourceEntryId_idx"
  ON "VocabularySense"("vocabularyItemId", "sourceEntryId");

CREATE INDEX "VocabularySense_translation_idx"
  ON "VocabularySense"("translation");

ALTER TABLE "VocabularySense"
  ADD CONSTRAINT "VocabularySense_vocabularyItemId_fkey"
  FOREIGN KEY ("vocabularyItemId") REFERENCES "VocabularyItem"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "VocabularyImportCheckpoint" (
  "datasetKey" TEXT NOT NULL,
  "sourceVersion" TEXT NOT NULL,
  "manifestHash" TEXT NOT NULL,
  "targetCount" INTEGER NOT NULL,
  "lastCompletedBatch" INTEGER NOT NULL DEFAULT -1,
  "processedHeadwords" INTEGER NOT NULL DEFAULT 0,
  "senseRows" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'in_progress',
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "VocabularyImportCheckpoint_pkey" PRIMARY KEY ("datasetKey")
);
