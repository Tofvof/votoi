UPDATE "VocabularyDomain"
SET "name" = 'AWS / Azure',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'aws-azure'
  AND "name" = 'AWS and Azure';
