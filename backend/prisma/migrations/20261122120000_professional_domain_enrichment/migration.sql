UPDATE "VocabularyDomain"
SET "name" = CASE "slug"
  WHEN 'meetings' THEN 'Meetings and Presentations'
  WHEN 'management' THEN 'Management and Leadership'
  WHEN 'administration' THEN 'Office Administration'
  WHEN 'contracts' THEN 'Contracts and Legal'
  WHEN 'databases' THEN 'Database and SQL'
  ELSE "name"
END,
"updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" IN ('meetings', 'management', 'administration', 'contracts', 'databases');

INSERT INTO "VocabularyDomain" ("id", "slug", "name", "parentId", "sortOrder", "createdAt", "updatedAt")
VALUES
  ('business-human-resources', 'business-human-resources', 'Human Resources', 'business-office', 9, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-recruitment', 'business-recruitment', 'Recruitment', 'business-office', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-finance-accounting', 'business-finance-accounting', 'Finance and Accounting', 'business-office', 11, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-marketing-sales', 'business-marketing-sales', 'Marketing and Sales', 'business-office', 12, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-customer-service', 'business-customer-service', 'Customer Service', 'business-office', 13, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-procurement', 'business-procurement', 'Procurement', 'business-office', 14, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('business-logistics-supply-chain', 'business-logistics-supply-chain', 'Logistics and Supply Chain', 'business-office', 15, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-linux', 'linux', 'Linux', 'it-technology', 14, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-windows-server', 'windows-server', 'Windows Server', 'it-technology', 15, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-aws-azure', 'aws-azure', 'AWS and Azure', 'it-technology', 16, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-devops', 'devops', 'DevOps', 'it-technology', 17, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-ci-cd', 'ci-cd', 'CI/CD', 'it-technology', 18, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-docker-containers', 'docker-containers', 'Docker and Containers', 'it-technology', 19, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-kubernetes', 'kubernetes', 'Kubernetes', 'it-technology', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-virtualization', 'virtualization', 'Virtualization', 'it-technology', 21, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-monitoring-observability', 'monitoring-observability', 'Monitoring and Observability', 'it-technology', 22, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('it-software-engineering', 'software-engineering', 'Software Engineering', 'it-technology', 23, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
