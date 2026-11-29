-- Only for reverting the v1 dictionary index migrations during a coordinated rollback.
-- Existing dictionary, account and progress rows are unaffected.
BEGIN;
DROP INDEX IF EXISTS "VocabularyItem_word_search_idx", "VocabularyItem_meaning_search_idx", "VocabularyItem_definition_search_idx", "VocabularySense_translation_search_idx", "VocabularyPronunciation_value_search_idx";
DROP INDEX IF EXISTS "VocabularyItem_lang_word_id_idx", "QuizAttempt_user_lang_quiz_idx";
COMMIT;
