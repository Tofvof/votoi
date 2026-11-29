import { Prisma } from '@prisma/client';
import { parseCsvColumns } from './vocabularyCatalog.js';
import type { ClassificationItemInput, DomainClassificationDraft } from './vocabularyClassification.js';

export const ONET_DOMAIN_SOURCE = {
  name: 'O*NET 31.0 Database',
  url: 'https://www.onetcenter.org/database.html',
  version: '31.0',
  license: 'CC BY 4.0',
} as const;

export const PROFESSIONAL_DOMAIN_RULES_VERSION = 'votoi-professional-domain-rules-1.0.0';

const KNOWLEDGE_FILE_HEADERS = [
  'O*NET-SOC Code',
  'Title',
  'Element ID',
  'Element Name',
  'Scale ID',
  'Scale Name',
  'Data Value',
  'N',
  'Standard Error',
  'Lower CI Bound',
  'Upper CI Bound',
  'Recommend Suppress',
  'Not Relevant',
  'Date',
  'Domain Source',
];

const SOFTWARE_FILE_HEADERS = [
  'O*NET-SOC Code',
  'Title',
  'Workplace Example',
  'Element ID',
  'Element Name',
  'Hot Technology',
  'In Demand',
];

export interface OnetDomainReferences {
  softwareRows: number;
  knowledgeRows: number;
  softwareElements: Set<string>;
  knowledgeElements: Set<string>;
  softwareElementsByHeadwordToken: Map<string, Set<string>>;
  softwareTermMatchCounts: Map<string, number>;
}

interface DomainEnrichmentRule {
  id: string;
  domainSlug: string;
  field: 'englishGloss' | 'translation';
  pattern: RegExp;
  confidence: number;
  headwordPattern?: RegExp;
  requiresGlossPattern?: RegExp;
  knowledgeElements?: string[];
  softwareElements?: string[];
  requiresSoftwareHeadwordMatch?: boolean;
}

const DOMAIN_RULES: DomainEnrichmentRule[] = [
  {
    id: 'onet-finance-accounting-gloss',
    domainSlug: 'business-finance-accounting',
    field: 'englishGloss',
    pattern: /\b(accounting|bookkeeping|ledger|financial record|financial information system|balance sheet|income statement|financial statement|price asked for a service|demand payment|invoice|budget)\b/iu,
    confidence: 0.72,
    knowledgeElements: ['Economics and Accounting'],
  },
  {
    id: 'onet-finance-accounting-translation',
    domainSlug: 'business-finance-accounting',
    field: 'translation',
    pattern: /\b(kế toán|ngân sách|hóa đơn|lập hóa đơn|phí dịch vụ)\b/iu,
    confidence: 0.64,
    knowledgeElements: ['Economics and Accounting'],
  },
  {
    id: 'onet-finance-payment-translation',
    domainSlug: 'business-finance-accounting',
    field: 'translation',
    pattern: /(thanh toán|trả tiền|trả nợ|phải trả|phải thu|chưa trả|đến hạn trả|có khả năng thanh toán|đề nghị thanh toán|đóng dấu đã thanh toán)/iu,
    confidence: 0.62,
    requiresGlossPattern: /\b(payment|pay|paying|paid|payable|debt|owed|bill|fee|price|repayment|installment|financial|accounting|give money|money paid)\b/iu,
    knowledgeElements: ['Economics and Accounting'],
  },
  {
    id: 'onet-business-presentations',
    domainSlug: 'meetings',
    field: 'translation',
    pattern: /\b(thuyết trình|bài thuyết trình)\b/iu,
    confidence: 0.62,
    headwordPattern: /^presentation$/iu,
    softwareElements: ['Presentation software'],
  },
  {
    id: 'onet-business-leadership',
    domainSlug: 'management',
    field: 'translation',
    pattern: /\b(lãnh đạo|khả năng lãnh đạo)\b/iu,
    confidence: 0.65,
    headwordPattern: /^leadership$/iu,
    knowledgeElements: ['Administration and Management'],
  },
  {
    id: 'onet-business-human-resources',
    domainSlug: 'business-human-resources',
    field: 'translation',
    pattern: /(nhân sự|nguồn nhân lực|quản trị nhân sự)/iu,
    confidence: 0.64,
    knowledgeElements: ['Personnel and Human Resources'],
  },
  {
    id: 'onet-business-recruitment',
    domainSlug: 'business-recruitment',
    field: 'translation',
    pattern: /\b(tuyển dụng)\b/iu,
    confidence: 0.62,
    knowledgeElements: ['Personnel and Human Resources'],
  },
  {
    id: 'onet-business-customer-service-gloss',
    domainSlug: 'business-customer-service',
    field: 'englishGloss',
    pattern: /\b(customer service|customer support|service representative|complaint resolution)\b/iu,
    confidence: 0.72,
    knowledgeElements: ['Customer and Personal Service'],
  },
  {
    id: 'onet-business-customer-service-translation',
    domainSlug: 'business-customer-service',
    field: 'translation',
    pattern: /\b(chăm sóc khách hàng|dịch vụ khách hàng|hỗ trợ khách hàng)\b/iu,
    confidence: 0.64,
    knowledgeElements: ['Customer and Personal Service'],
  },
  {
    id: 'onet-business-marketing-sales',
    domainSlug: 'business-marketing-sales',
    field: 'englishGloss',
    pattern: /\b(sales and marketing|marketing campaign|sale of goods|selling goods|salesperson|sell goods|advertising campaign|customer acquisition)\b/iu,
    confidence: 0.7,
    knowledgeElements: ['Sales and Marketing'],
  },
  {
    id: 'onet-business-procurement-gloss',
    domainSlug: 'business-procurement',
    field: 'englishGloss',
    pattern: /\b(procurement|purchase order|purchasing for an organization|acquisition of goods for a company)\b/iu,
    confidence: 0.72,
    softwareElements: ['Procurement software'],
  },
  {
    id: 'onet-business-procurement-translation',
    domainSlug: 'business-procurement',
    field: 'translation',
    pattern: /\b(thu mua)\b/iu,
    confidence: 0.62,
    softwareElements: ['Procurement software'],
  },
  {
    id: 'onet-business-logistics',
    domainSlug: 'business-logistics-supply-chain',
    field: 'englishGloss',
    pattern: /\b(logistics|supply chain|freight|shipment|warehouse|inventory management|distribution network)\b/iu,
    confidence: 0.72,
    softwareElements: ['Materials requirements planning logistics and supply chain software'],
  },
  {
    id: 'onet-business-import',
    domainSlug: 'business-logistics-supply-chain',
    field: 'translation',
    pattern: /\b(nhập khẩu)\b/iu,
    confidence: 0.62,
    headwordPattern: /^import$/iu,
    softwareElements: ['Materials requirements planning logistics and supply chain software'],
  },
  {
    id: 'onet-business-office-administration',
    domainSlug: 'administration',
    field: 'englishGloss',
    pattern: /\b(office administration|business administration|administrative work|clerical work)\b/iu,
    confidence: 0.7,
    knowledgeElements: ['Administrative'],
  },
  {
    id: 'onet-business-contracts',
    domainSlug: 'contracts',
    field: 'englishGloss',
    pattern: /\b(legal contract|legally binding agreement|contract between|agreement between parties)\b/iu,
    confidence: 0.72,
    knowledgeElements: ['Law and Government'],
  },
  {
    id: 'onet-it-database-translation',
    domainSlug: 'databases',
    field: 'translation',
    pattern: /\b(cơ sở dữ liệu|csdl)\b/iu,
    confidence: 0.68,
    softwareElements: ['Data base management system software', 'Data base user interface and query software'],
    requiresSoftwareHeadwordMatch: true,
  },
  {
    id: 'onet-it-systems-administration-server',
    domainSlug: 'systems-administration',
    field: 'translation',
    pattern: /(máy chủ)/iu,
    confidence: 0.62,
    softwareElements: ['Application server software', 'Communications server software', 'File server software'],
    requiresSoftwareHeadwordMatch: true,
  },
  {
    id: 'onet-it-linux',
    domainSlug: 'linux',
    field: 'translation',
    pattern: /(linux|hệ điều hành linux)/iu,
    confidence: 0.7,
    softwareElements: ['Operating system software'],
    requiresSoftwareHeadwordMatch: true,
  },
  {
    id: 'onet-it-windows-server',
    domainSlug: 'windows-server',
    field: 'translation',
    pattern: /(windows server|máy chủ windows)/iu,
    confidence: 0.7,
    softwareElements: ['Operating system software'],
    requiresSoftwareHeadwordMatch: true,
  },
  {
    id: 'onet-it-aws-azure',
    domainSlug: 'aws-azure',
    field: 'translation',
    pattern: /(aws|amazon web services|azure|điện toán đám mây aws|điện toán đám mây azure)/iu,
    confidence: 0.68,
    softwareElements: ['Cloud-based data access and sharing software'],
    requiresSoftwareHeadwordMatch: true,
  },
  {
    id: 'onet-it-docker-containers',
    domainSlug: 'docker-containers',
    field: 'englishGloss',
    pattern: /\b(containerization|container runtime|container orchestration|docker container)\b/iu,
    confidence: 0.68,
    requiresSoftwareHeadwordMatch: true,
  },
  {
    id: 'onet-it-kubernetes',
    domainSlug: 'kubernetes',
    field: 'englishGloss',
    pattern: /\b(kubernetes|container orchestration)\b/iu,
    confidence: 0.68,
    requiresSoftwareHeadwordMatch: true,
  },
  {
    id: 'onet-it-virtualization',
    domainSlug: 'virtualization',
    field: 'englishGloss',
    pattern: /\b(virtualization|virtual machine|hypervisor)\b/iu,
    confidence: 0.68,
    softwareElements: ['Software defined networking/ virtualization software'],
  },
  {
    id: 'onet-it-devops',
    domainSlug: 'devops',
    field: 'englishGloss',
    pattern: /\b(devops|site reliability engineering|deployment automation)\b/iu,
    confidence: 0.68,
    softwareElements: ['Development environment software'],
  },
  {
    id: 'onet-it-ci-cd',
    domainSlug: 'ci-cd',
    field: 'englishGloss',
    pattern: /\b(continuous integration|continuous delivery|continuous deployment|deployment pipeline|ci\/cd)\b/iu,
    confidence: 0.68,
    softwareElements: ['Development environment software'],
  },
  {
    id: 'onet-it-monitoring-observability',
    domainSlug: 'monitoring-observability',
    field: 'englishGloss',
    pattern: /\b(system monitoring|network monitoring|event log monitoring|observability|application performance monitoring)\b/iu,
    confidence: 0.68,
    softwareElements: ['Network monitoring software'],
  },
  {
    id: 'onet-it-software-engineering',
    domainSlug: 'software-engineering',
    field: 'englishGloss',
    pattern: /\b(software engineering|software architecture|software development process|software design)\b/iu,
    confidence: 0.68,
    softwareElements: ['Development environment software'],
  },
  {
    id: 'onet-general-transportation-port',
    domainSlug: 'transportation',
    field: 'translation',
    pattern: /(cảng|mạn trái|sân bay|phi trường)/iu,
    confidence: 0.6,
    headwordPattern: /^(port|airport|harbor|dock)$/iu,
    knowledgeElements: ['Transportation'],
  },
];

function parseRecords(contents: string, context: string, expectedHeaders: string[]): Record<string, string>[] {
  const lines = contents.replace(/^\uFEFF/u, '').split(/\r?\n/u);
  const headerLine = lines.shift();
  if (!headerLine) throw new Error(`${context}: CSV file is empty`);
  const headers = parseCsvColumns(headerLine).map((header) => header.trim());
  if (JSON.stringify(headers) !== JSON.stringify(expectedHeaders)) {
    throw new Error(`${context}: unexpected CSV headers`);
  }
  return lines.flatMap((line, index) => {
    if (!line.trim()) return [];
    const values = parseCsvColumns(line);
    if (values.length !== headers.length) {
      throw new Error(`${context}:${index + 2}: expected ${headers.length} columns, received ${values.length}`);
    }
    return [Object.fromEntries(headers.map((header, column) => [header, values[column]!.trim()]))];
  });
}

function normalizedTokens(value: string): string[] {
  return value.normalize('NFKC').toLocaleLowerCase('en-US').match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function parseOnetDomainReferences(softwareCsv: string, knowledgeCsv: string): OnetDomainReferences {
  const softwareRows = parseRecords(softwareCsv, 'O*NET software_skills.csv', SOFTWARE_FILE_HEADERS);
  const knowledgeRows = parseRecords(knowledgeCsv, 'O*NET knowledge.csv', KNOWLEDGE_FILE_HEADERS);
  const softwareElements = new Set<string>();
  const knowledgeElements = new Set<string>();
  const softwareElementsByHeadwordToken = new Map<string, Set<string>>();
  const softwareTermMatchCounts = new Map<string, number>();

  for (const row of softwareRows) {
    const example = row['Workplace Example']!;
    const element = row['Element Name']!;
    softwareElements.add(element);
    for (const token of normalizedTokens(example)) {
      const elements = softwareElementsByHeadwordToken.get(token) ?? new Set<string>();
      elements.add(element);
      softwareElementsByHeadwordToken.set(token, elements);
      softwareTermMatchCounts.set(token, (softwareTermMatchCounts.get(token) ?? 0) + 1);
    }
  }
  for (const row of knowledgeRows) knowledgeElements.add(row['Element Name']!);

  return {
    softwareRows: softwareRows.length,
    knowledgeRows: knowledgeRows.length,
    softwareElements,
    knowledgeElements,
    softwareElementsByHeadwordToken,
    softwareTermMatchCounts,
  };
}

function sourceEvidence(
  rule: DomainEnrichmentRule,
  headword: string,
  references: OnetDomainReferences,
): { knowledgeElements: string[]; softwareElements: string[]; softwareTermMatchCount: number } | null {
  const knowledgeElements = rule.knowledgeElements ?? [];
  const softwareElements = (rule.softwareElements ?? []).filter((element) => references.softwareElements.has(element));
  if (knowledgeElements.some((element) => !references.knowledgeElements.has(element))) return null;
  if ((rule.softwareElements?.length ?? 0) > 0 && softwareElements.length === 0) return null;
  if (rule.requiresSoftwareHeadwordMatch) {
    const token = normalizedTokens(headword).join(' ');
    const matchedElements = references.softwareElementsByHeadwordToken.get(token);
    if (!matchedElements) return null;
    if (softwareElements.length && !softwareElements.some((element) => matchedElements.has(element))) return null;
  }
  if (knowledgeElements.length === 0 && softwareElements.length === 0 && !rule.requiresSoftwareHeadwordMatch) return null;
  return {
    knowledgeElements,
    softwareElements,
    softwareTermMatchCount: references.softwareTermMatchCounts.get(normalizedTokens(headword).join(' ')) ?? 0,
  };
}

export function buildProfessionalDomainRowsForItem(
  item: ClassificationItemInput,
  references: OnetDomainReferences,
): DomainClassificationDraft[] {
  const rows = new Map<string, DomainClassificationDraft>();
  for (const sense of item.senses) {
    for (const rule of DOMAIN_RULES) {
      if (rule.headwordPattern && !rule.headwordPattern.test(item.word)) continue;
      const evidenceSource = sourceEvidence(rule, item.word, references);
      if (!evidenceSource) continue;
      const value = rule.field === 'englishGloss' ? sense.englishGloss ?? '' : sense.translation;
      const match = value.match(rule.pattern);
      if (!match) continue;
      if (rule.requiresGlossPattern && !rule.requiresGlossPattern.test(sense.englishGloss ?? '')) continue;
      const row: DomainClassificationDraft = {
        vocabularySenseId: sense.id,
        domainSlug: rule.domainSlug,
        isPrimary: false,
        classificationStatus: 'ESTIMATED',
        confidence: rule.confidence,
        evidence: {
          scope: 'sense',
          field: rule.field,
          matchedText: match[0],
          ...(rule.field === 'englishGloss' ? { englishGloss: value } : { translation: value }),
          ruleId: rule.id,
          confidenceMeaning: 'heuristic specificity score, not a calibrated probability',
          sourceEvidence: {
            onetKnowledgeElements: evidenceSource.knowledgeElements,
            onetSoftwareSkillElements: evidenceSource.softwareElements,
            onetSoftwareExampleTokenMatches: evidenceSource.softwareTermMatchCount,
            limitation: 'O*NET occupational data is not a word- or sense-level vocabulary label; the sense assignment is a local estimate.',
          },
        },
        sourceName: `${ONET_DOMAIN_SOURCE.name}; VOTOI local sense matching`,
        sourceUrl: ONET_DOMAIN_SOURCE.url,
        sourceVersion: `${ONET_DOMAIN_SOURCE.version}; ${PROFESSIONAL_DOMAIN_RULES_VERSION}`,
        sourceLicense: `${ONET_DOMAIN_SOURCE.license}; attribution to U.S. Department of Labor, Employment and Training Administration required`,
      };
      const key = `${row.vocabularySenseId}\t${row.domainSlug}`;
      const previous = rows.get(key);
      if (!previous || previous.confidence < row.confidence) rows.set(key, row);
    }
  }
  return [...rows.values()].sort((left, right) =>
    left.vocabularySenseId.localeCompare(right.vocabularySenseId)
    || left.domainSlug.localeCompare(right.domainSlug));
}

export function professionalDomainSourceMetadata(references: OnetDomainReferences) {
  return {
    name: ONET_DOMAIN_SOURCE.name,
    url: ONET_DOMAIN_SOURCE.url,
    version: ONET_DOMAIN_SOURCE.version,
    license: ONET_DOMAIN_SOURCE.license,
    softwareRows: references.softwareRows,
    knowledgeRows: references.knowledgeRows,
    distinctSoftwareElements: references.softwareElements.size,
    distinctKnowledgeElements: references.knowledgeElements.size,
  };
}
