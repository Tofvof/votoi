CREATE INDEX "VocabularyItem_lang_word_id_idx" ON "VocabularyItem" ("languageCode","word","id");
CREATE INDEX "QuizAttempt_user_lang_quiz_idx" ON "QuizAttempt" ("userId","languageCode","quizId");
