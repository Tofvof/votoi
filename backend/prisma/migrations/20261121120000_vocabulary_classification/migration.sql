CREATE TYPE "CEFRLevel" AS ENUM ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');
CREATE TYPE "ClassificationStatus" AS ENUM ('VERIFIED', 'ESTIMATED', 'UNCLASSIFIED');
CREATE TYPE "VocabularyTagType" AS ENUM ('EXAM', 'LEARNING');

CREATE TABLE "VocabularyCefrClassification" (
  "id" UUID NOT NULL,
  "vocabularyItemId" UUID NOT NULL,
  "partOfSpeech" TEXT NOT NULL,
  "cefrLevel" "CEFRLevel",
  "classificationStatus" "ClassificationStatus" NOT NULL DEFAULT 'UNCLASSIFIED',
  "confidence" DOUBLE PRECISION,
  "evidence" JSONB,
  "sourceName" TEXT,
  "sourceUrl" TEXT,
  "sourceVersion" TEXT,
  "sourceLicense" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VocabularyCefrClassification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VocabularyCefrClassification_vocabularyItemId_fkey"
    FOREIGN KEY ("vocabularyItemId") REFERENCES "VocabularyItem"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "VocabularyCefrClassification_vocabularyItemId_partOfSpeech_key"
  ON "VocabularyCefrClassification"("vocabularyItemId", "partOfSpeech");
CREATE INDEX "VocabularyCefrClassification_cefrLevel_classificationStatus_idx"
  ON "VocabularyCefrClassification"("cefrLevel", "classificationStatus");

CREATE TABLE "VocabularySenseCefrClassification" (
  "vocabularySenseId" UUID NOT NULL,
  "cefrLevel" "CEFRLevel",
  "classificationStatus" "ClassificationStatus" NOT NULL DEFAULT 'UNCLASSIFIED',
  "confidence" DOUBLE PRECISION,
  "evidence" JSONB,
  "sourceName" TEXT,
  "sourceUrl" TEXT,
  "sourceVersion" TEXT,
  "sourceLicense" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VocabularySenseCefrClassification_pkey" PRIMARY KEY ("vocabularySenseId"),
  CONSTRAINT "VocabularySenseCefrClassification_vocabularySenseId_fkey"
    FOREIGN KEY ("vocabularySenseId") REFERENCES "VocabularySense"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "VocabularySenseCefrClassification_cefrLevel_classificationS_idx"
  ON "VocabularySenseCefrClassification"("cefrLevel", "classificationStatus");

CREATE TABLE "VocabularyDomain" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "parentId" TEXT,
  "sortOrder" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VocabularyDomain_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VocabularyDomain_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "VocabularyDomain"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "VocabularyDomain_slug_key" ON "VocabularyDomain"("slug");
CREATE INDEX "VocabularyDomain_parentId_sortOrder_idx"
  ON "VocabularyDomain"("parentId", "sortOrder");

CREATE TABLE "VocabularySenseDomainClassification" (
  "vocabularySenseId" UUID NOT NULL,
  "domainId" TEXT NOT NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "classificationStatus" "ClassificationStatus" NOT NULL,
  "confidence" DOUBLE PRECISION,
  "evidence" JSONB NOT NULL,
  "sourceName" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "sourceVersion" TEXT NOT NULL,
  "sourceLicense" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VocabularySenseDomainClassification_pkey"
    PRIMARY KEY ("vocabularySenseId", "domainId"),
  CONSTRAINT "VocabularySenseDomainClassification_vocabularySenseId_fkey"
    FOREIGN KEY ("vocabularySenseId") REFERENCES "VocabularySense"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VocabularySenseDomainClassification_domainId_fkey"
    FOREIGN KEY ("domainId") REFERENCES "VocabularyDomain"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "VocabularySenseDomainClassification_domainId_classification_idx"
  ON "VocabularySenseDomainClassification"("domainId", "classificationStatus");
CREATE TABLE "VocabularyExamTag" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "tagType" "VocabularyTagType" NOT NULL,
  "description" TEXT NOT NULL,
  CONSTRAINT "VocabularyExamTag_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VocabularyExamTag_slug_key" ON "VocabularyExamTag"("slug");

CREATE TABLE "VocabularyItemExamTagAssignment" (
  "vocabularyItemId" UUID NOT NULL,
  "tagId" TEXT NOT NULL,
  "sourceName" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "sourceVersion" TEXT NOT NULL,
  "sourceLicense" TEXT NOT NULL,
  "classificationStatus" "ClassificationStatus" NOT NULL,
  "confidence" DOUBLE PRECISION,
  "evidence" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VocabularyItemExamTagAssignment_pkey"
    PRIMARY KEY ("vocabularyItemId", "tagId", "sourceName", "sourceVersion"),
  CONSTRAINT "VocabularyItemExamTagAssignment_vocabularyItemId_fkey"
    FOREIGN KEY ("vocabularyItemId") REFERENCES "VocabularyItem"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VocabularyItemExamTagAssignment_tagId_fkey"
    FOREIGN KEY ("tagId") REFERENCES "VocabularyExamTag"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "VocabularyItemExamTagAssignment_tagId_classificationStatus_idx"
  ON "VocabularyItemExamTagAssignment"("tagId", "classificationStatus");

CREATE TABLE "VocabularyClassificationCheckpoint" (
  "datasetKey" TEXT NOT NULL,
  "sourceVersion" TEXT NOT NULL,
  "manifestHash" TEXT NOT NULL,
  "targetCount" INTEGER NOT NULL,
  "processedCount" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'in_progress',
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VocabularyClassificationCheckpoint_pkey" PRIMARY KEY ("datasetKey")
);

INSERT INTO "VocabularyDomain" ("id", "slug", "name", "parentId", "sortOrder", "createdAt", "updatedAt")
VALUES
  ('general-english', 'general-english', 'General English', NULL, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-office', 'business-office', 'Business & Office', NULL, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-technology', 'it-technology', 'IT & Technology', NULL, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('finance-accounting', 'finance-accounting', 'Finance & Accounting', NULL, 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('marketing-sales', 'marketing-sales', 'Marketing & Sales', NULL, 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('hr-recruitment', 'hr-recruitment', 'HR & Recruitment', NULL, 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('education-academic', 'education-academic', 'Education & Academic', NULL, 6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('healthcare-medicine', 'healthcare-medicine', 'Healthcare & Medicine', NULL, 7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('engineering-industry', 'engineering-industry', 'Engineering & Industry', NULL, 8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('other-professional-areas', 'other-professional-areas', 'Other Professional Areas', NULL, 9, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-daily-life', 'daily-life', 'Daily Life', 'general-english', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-family-relationships', 'family-relationships', 'Family and Relationships', 'general-english', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-food-cooking', 'food-cooking', 'Food and Cooking', 'general-english', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-shopping', 'shopping', 'Shopping', 'general-english', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-travel', 'travel', 'Travel', 'general-english', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-transportation', 'transportation', 'Transportation', 'general-english', 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-communication', 'communication', 'Communication', 'general-english', 6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-emotions-personality', 'emotions-personality', 'Emotions and Personality', 'general-english', 7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('general-health-lifestyle', 'health-lifestyle', 'Health and Lifestyle', 'general-english', 8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-communication', 'business-communication', 'Business Communication', 'business-office', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-meetings', 'meetings', 'Meetings', 'business-office', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-negotiation', 'negotiation', 'Negotiation', 'business-office', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-management', 'management', 'Management', 'business-office', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-administration', 'administration', 'Administration', 'business-office', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-project-management', 'project-management', 'Project Management', 'business-office', 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-contracts', 'contracts', 'Contracts', 'business-office', 6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-office-operations', 'office-operations', 'Office Operations', 'business-office', 7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-strategy', 'business-strategy', 'Business Strategy', 'business-office', 8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-programming', 'programming', 'Programming', 'it-technology', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-software-development', 'software-development', 'Software Development', 'it-technology', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-hardware', 'hardware', 'Hardware', 'it-technology', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-operating-systems', 'operating-systems', 'Operating Systems', 'it-technology', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-networking', 'networking', 'Networking', 'it-technology', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-cloud-computing', 'cloud-computing', 'Cloud Computing', 'it-technology', 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-devops-cicd', 'devops-ci-cd', 'DevOps and CI/CD', 'it-technology', 6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-cybersecurity', 'cybersecurity', 'Cybersecurity', 'it-technology', 7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-databases', 'databases', 'Databases', 'it-technology', 8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-data-engineering', 'data-engineering', 'Data Engineering', 'it-technology', 9, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-artificial-intelligence', 'artificial-intelligence', 'Artificial Intelligence', 'it-technology', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-machine-learning', 'machine-learning', 'Machine Learning', 'it-technology', 11, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-support-helpdesk', 'it-support-helpdesk', 'IT Support and Helpdesk', 'it-technology', 12, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-systems-administration', 'systems-administration', 'Systems Administration', 'it-technology', 13, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('finance-banking', 'banking', 'Banking', 'finance-accounting', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('finance-investment', 'investment', 'Investment', 'finance-accounting', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('finance-accounting-accounting', 'accounting', 'Accounting', 'finance-accounting', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('finance-taxation', 'taxation', 'Taxation', 'finance-accounting', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('finance-budgeting', 'budgeting', 'Budgeting', 'finance-accounting', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('finance-insurance', 'insurance', 'Insurance', 'finance-accounting', 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('finance-reporting', 'financial-reporting', 'Financial Reporting', 'finance-accounting', 6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('marketing-digital', 'digital-marketing', 'Digital Marketing', 'marketing-sales', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('marketing-advertising', 'advertising', 'Advertising', 'marketing-sales', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('marketing-branding', 'branding', 'Branding', 'marketing-sales', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('marketing-sales-sales', 'sales', 'Sales', 'marketing-sales', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('marketing-ecommerce', 'e-commerce', 'E-commerce', 'marketing-sales', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('marketing-acquisition', 'customer-acquisition', 'Customer Acquisition', 'marketing-sales', 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('hr-recruitment-recruitment', 'recruitment', 'Recruitment', 'hr-recruitment', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('hr-compensation', 'compensation', 'Compensation', 'hr-recruitment', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('hr-employee-management', 'employee-management', 'Employee Management', 'hr-recruitment', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('hr-training', 'training', 'Training', 'hr-recruitment', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('hr-workplace-relations', 'workplace-relations', 'Workplace Relations', 'hr-recruitment', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('education-academic-english', 'academic-english', 'Academic English', 'education-academic', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('education-research', 'research', 'Research', 'education-academic', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('education-literature', 'literature', 'Literature', 'education-academic', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('education-ielts', 'ielts', 'IELTS', 'education-academic', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('education-toefl', 'toefl', 'TOEFL', 'education-academic', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('education-academic-writing', 'academic-writing', 'Academic Writing', 'education-academic', 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('education-teaching', 'teaching', 'Teaching', 'education-academic', 6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('health-anatomy', 'anatomy', 'Anatomy', 'healthcare-medicine', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('health-symptoms', 'symptoms', 'Symptoms', 'healthcare-medicine', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('health-diagnosis', 'diagnosis', 'Diagnosis', 'healthcare-medicine', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('health-treatment', 'treatment', 'Treatment', 'healthcare-medicine', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('health-medical-equipment', 'medical-equipment', 'Medical Equipment', 'healthcare-medicine', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('engineering-mechanical', 'mechanical-engineering', 'Mechanical Engineering', 'engineering-industry', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('engineering-electrical', 'electrical-engineering', 'Electrical Engineering', 'engineering-industry', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('engineering-electronics', 'electronics', 'Electronics', 'engineering-industry', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('engineering-automation', 'automation', 'Automation', 'engineering-industry', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('engineering-manufacturing', 'manufacturing', 'Manufacturing', 'engineering-industry', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('engineering-construction', 'construction', 'Construction', 'engineering-industry', 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('other-legal', 'legal', 'Legal', 'other-professional-areas', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('other-logistics-supply-chain', 'logistics-supply-chain', 'Logistics and Supply Chain', 'other-professional-areas', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('other-customer-service', 'customer-service', 'Customer Service', 'other-professional-areas', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('other-science', 'science', 'Science', 'other-professional-areas', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('other-hospitality-tourism', 'hospitality-tourism', 'Hospitality and Tourism', 'other-professional-areas', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('other-government-administration', 'government-public-administration', 'Government and Public Administration', 'other-professional-areas', 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "VocabularyExamTag" ("id", "slug", "name", "tagType", "description")
VALUES
  ('toeic', 'toeic', 'TOEIC', 'EXAM', 'Verified membership in the TOEIC Service List; not an official ETS vocabulary endorsement.'),
  ('ielts', 'ielts', 'IELTS', 'EXAM', 'No authoritative IELTS vocabulary source is currently assigned.'),
  ('toefl', 'toefl', 'TOEFL', 'EXAM', 'No authoritative TOEFL vocabulary source is currently assigned.'),
  ('academic-english', 'academic-english', 'Academic English', 'LEARNING', 'Verified membership in the New Academic Word List; this does not imply IELTS or TOEFL membership.'),
  ('workplace-english', 'workplace-english', 'Workplace English', 'LEARNING', 'Verified membership in the Business Service List; not an official exam vocabulary list.'),
  ('general-communication', 'general-communication', 'General Communication', 'LEARNING', 'Verified membership in the New General Service List or its Graded Reader list.');
