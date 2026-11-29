-- PostgreSQL pg_trgm supports the case-insensitive substring search used by Prisma.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "VocabularyItem_word_search_idx" ON "VocabularyItem" USING GIN ("word" gin_trgm_ops);
CREATE INDEX "VocabularyItem_meaning_search_idx" ON "VocabularyItem" USING GIN ("meaning" gin_trgm_ops);
CREATE INDEX "VocabularyItem_definition_search_idx" ON "VocabularyItem" USING GIN ("definition" gin_trgm_ops);
CREATE INDEX "VocabularySense_translation_search_idx" ON "VocabularySense" USING GIN ("translation" gin_trgm_ops);
CREATE INDEX "VocabularyPronunciation_value_search_idx" ON "VocabularyPronunciation" USING GIN ("value" gin_trgm_ops);
