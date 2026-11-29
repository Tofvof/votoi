import { Prisma } from '@prisma/client';
import { normalizeHeadword, parseCsvColumns } from './vocabularyCatalog.js';
import { SOURCE_LICENSE, SOURCE_NAME, SOURCE_URL, SOURCE_VERSION } from './vocabularyCatalog.js';

export const CLASSIFICATION_RULES_VERSION = 'votoi-lexical-rules-1.0.0';
export const CLASSIFICATION_DATASET_KEY = 'votoi-vocabulary-classification-v1';

export const CEFRJ_SOURCE = {
  name: 'CEFR-J Wordlist',
  url: 'https://www.cefr-j.org/download.html',
  version: '1.6',
  license: 'Copyright Tono Laboratory at TUFS; research and commercial use permitted with citation',
};

export const OCTANOVE_SOURCE = {
  name: 'Octanove Vocabulary Profile C1/C2',
  url: 'https://github.com/openlanguageprofiles/olp-en-cefrj/blob/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f/octanove-vocabulary-profile-c1c2-1.0.csv',
  version: '1.0',
  license: 'CC BY-SA 4.0',
};

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = typeof CEFR_LEVELS[number];
export type ClassificationStatus = 'VERIFIED' | 'ESTIMATED' | 'UNCLASSIFIED';

export interface CefrSourceLabel {
  headword: string;
  partOfSpeech: string;
  cefrLevel: CefrLevel;
  sourceName: string;
  sourceUrl: string;
  sourceVersion: string;
  sourceLicense: string;
  categories: string[];
}

export interface CefrReferences {
  labelsByWordPos: Map<string, CefrSourceLabel[]>;
  sourceRowCounts: Record<string, number>;
  missingPosRowCounts: Record<string, number>;
}

export interface CefrClassificationDraft {
  partOfSpeech: string;
  cefrLevel: CefrLevel | null;
  classificationStatus: ClassificationStatus;
  confidence: null;
  evidence: Prisma.InputJsonObject;
  sourceName: string | null;
  sourceUrl: string | null;
  sourceVersion: string | null;
  sourceLicense: string | null;
}

export interface ClassificationSenseInput {
  id: string;
  partOfSpeech: string | null;
  translation: string;
  englishGloss: string | null;
}

export interface ClassificationItemInput {
  id: string;
  word: string;
  partOfSpeech: string | null;
  topicSources: Prisma.JsonValue;
  senses: ClassificationSenseInput[];
}

export interface DomainClassificationDraft {
  vocabularySenseId: string;
  domainSlug: string;
  isPrimary: boolean;
  classificationStatus: 'ESTIMATED';
  confidence: number;
  evidence: Prisma.InputJsonObject;
  sourceName: string;
  sourceUrl: string;
  sourceVersion: string;
  sourceLicense: string;
}

export interface ExamTagAssignmentDraft {
  tagId: string;
  sourceName: string;
  sourceUrl: string;
  sourceVersion: string;
  sourceLicense: string;
  classificationStatus: 'VERIFIED';
  confidence: null;
  evidence: Prisma.InputJsonObject;
}

interface DomainHintRule {
  id: string;
  domainSlug: string;
  categories: string[];
  pattern: RegExp;
}

interface DomainGlossRule {
  id: string;
  domainSlug: string;
  pattern: RegExp;
}

interface DomainTranslationRule {
  id: string;
  domainSlug: string;
  pattern: RegExp;
}

const DOMAIN_HINT_RULES: DomainHintRule[] = [
  {
    id: 'cefrj-family-relationships',
    domainSlug: 'family-relationships',
    categories: ['Family life', 'Relations with other people', 'Personal identification'],
    pattern: /\b(family|parent|child|relative|relationship|friend|marriage|marry|sibling|spouse)\b/iu,
  },
  {
    id: 'cefrj-food-cooking',
    domainSlug: 'food-cooking',
    categories: ['Food and drink'],
    pattern: /\b(food|drink|meal|dish|cook|ingredient|edible|beverage|recipe)\b/iu,
  },
  {
    id: 'cefrj-shopping',
    domainSlug: 'shopping',
    categories: ['Shopping', 'Things in the town, shops and shopping'],
    pattern: /\b(buy|purchase|shop|retail|customer|sale|seller|pay)\b/iu,
  },
  {
    id: 'cefrj-travel',
    domainSlug: 'travel',
    categories: ['Ways of travelling', 'Travel and services vocab', 'Holidays', 'Travel'],
    pattern: /\b(travel|trip|journey|holiday|tour|route|ticket|voyage|traveller|tourist)\b/iu,
  },
  {
    id: 'cefrj-transportation',
    domainSlug: 'transportation',
    categories: ['Ways of travelling', 'Travel and services vocab'],
    pattern: /\b(vehicle|transport|car|bus|train|railway|aircraft|ship|bicycle|traffic)\b/iu,
  },
  {
    id: 'cefrj-communication',
    domainSlug: 'communication',
    categories: ['Media', 'Language', 'News, lifestyles and current affairs'],
    pattern: /\b(communicat|message|speak|talk|broadcast|letter|phone|language|news|report|media|television|radio)\w*\b/iu,
  },
  {
    id: 'cefrj-emotions-personality',
    domainSlug: 'emotions-personality',
    categories: ['Adjectives: personality, description, feelings'],
    pattern: /\b(emotion|feeling|mood|personality|temperament|happy|sad|afraid|angry|brave|calm)\b/iu,
  },
  {
    id: 'cefrj-health-lifestyle',
    domainSlug: 'health-lifestyle',
    categories: ['Health and body care'],
    pattern: /\b(health|body|medical|illness|disease|exercise|care|healthy|symptom)\b/iu,
  },
  {
    id: 'cefrj-education',
    domainSlug: 'education-academic',
    categories: ['Education'],
    pattern: /\b(education|school|teacher|teach|student|learn|class|lesson|study|university)\b/iu,
  },
  {
    id: 'cefrj-literature',
    domainSlug: 'literature',
    categories: ['Books and literature'],
    pattern: /\b(book|literature|novel|poem|poetry|author|writer|literary)\b/iu,
  },
  {
    id: 'cefrj-daily-life',
    domainSlug: 'daily-life',
    categories: [
      'Daily life',
      'Objects and rooms',
      'House and home, environment',
      'Clothes',
      'Weather',
      'Places',
      'Nationalities and countries',
      'Personal information',
      'Personal identification',
      'Colours',
      'Dimensions',
      'Hobbies and pastimes',
      'Leisure activities',
      'Hobbies and lifestyles',
      'Free time, entertainment',
    ],
    pattern: /\b(daily life|everyday|routine|house|home|room|furniture|clothing|wear|weather|rain|wind|country|nation|city|address|nationality|colour|color|size|hobby|leisure|pastime|entertainment)\b/iu,
  },
  {
    id: 'cefrj-workplace',
    domainSlug: 'business-office',
    categories: ['Work and jobs'],
    pattern: /\b(office|business|company|employer|employee|profession|occupation|workplace|work for)\b/iu,
  },
  {
    id: 'cefrj-science',
    domainSlug: 'science',
    categories: ['Scientific development'],
    pattern: /\b(scientific|science|experiment|laboratory|research)\b/iu,
  },
];

const DOMAIN_GLOSS_RULES: DomainGlossRule[] = [
  { id: 'business-communication', domainSlug: 'business-communication', pattern: /\b(business communication|business correspondence|professional communication|commercial correspondence)\b/iu },
  { id: 'business-meetings', domainSlug: 'meetings', pattern: /\b(business meeting|staff meeting|meeting of directors|agenda|minutes of a meeting|business conference)\b/iu },
  { id: 'business-negotiation', domainSlug: 'negotiation', pattern: /\b(business negotiation|negotiate a contract|bargain over|terms of a deal|negotiat\w* a price)\b/iu },
  { id: 'business-management', domainSlug: 'management', pattern: /\b(management|manage a business|supervise employees|manager of a company|personnel management)\b/iu },
  { id: 'business-administration', domainSlug: 'administration', pattern: /\b(office administration|business administration|administrative work|clerical work)\b/iu },
  { id: 'business-project-management', domainSlug: 'project-management', pattern: /\b(project management|project manager|project plan|manage a project)\b/iu },
  { id: 'business-contracts', domainSlug: 'contracts', pattern: /\b(legal contract|legally binding agreement|contract between|agreement between parties)\b/iu },
  { id: 'business-office-operations', domainSlug: 'office-operations', pattern: /\b(office work|office equipment|office operation|clerical|secretary)\b/iu },
  { id: 'business-strategy', domainSlug: 'business-strategy', pattern: /\b(business strategy|corporate strategy|business plan|commercial strategy)\b/iu },

  { id: 'it-programming', domainSlug: 'programming', pattern: /\b(computer programming|programming language|computer algorithm|algorithm used by a computer)\b/iu },
  { id: 'it-software-development', domainSlug: 'software-development', pattern: /\b(software development|computer software|application software|software program)\b/iu },
  { id: 'it-hardware', domainSlug: 'hardware', pattern: /\b(computer hardware|computer component|computer peripheral|hardware device)\b/iu },
  { id: 'it-operating-systems', domainSlug: 'operating-systems', pattern: /\b(operating system|system software|kernel of an operating system)\b/iu },
  { id: 'it-networking', domainSlug: 'networking', pattern: /\b(computer network|network protocol|client-server|internet protocol|network server)\b/iu },
  { id: 'it-cloud-computing', domainSlug: 'cloud-computing', pattern: /\b(cloud computing|cloud service|cloud storage|hosted computing)\b/iu },
  { id: 'it-devops-cicd', domainSlug: 'devops-ci-cd', pattern: /\b(devops|continuous integration|continuous delivery|deployment pipeline|ci\/cd)\b/iu },
  { id: 'it-cybersecurity', domainSlug: 'cybersecurity', pattern: /\b(cybersecurity|computer security|encryption|malware|firewall|antivirus)\b/iu },
  { id: 'it-databases', domainSlug: 'databases', pattern: /\b(database|database management|query language|database record|relational database)\b/iu },
  { id: 'it-data-engineering', domainSlug: 'data-engineering', pattern: /\b(data pipeline|data engineering|data warehouse|etl process)\b/iu },
  { id: 'it-artificial-intelligence', domainSlug: 'artificial-intelligence', pattern: /\b(artificial intelligence|machine intelligence|ai system)\b/iu },
  { id: 'it-machine-learning', domainSlug: 'machine-learning', pattern: /\b(machine learning|neural network|trained by data)\b/iu },
  { id: 'it-support-helpdesk', domainSlug: 'it-support-helpdesk', pattern: /\b(it support|technical support|help desk|troubleshoot a computer)\b/iu },
  { id: 'it-systems-administration', domainSlug: 'systems-administration', pattern: /\b(system administrator|systems administration|administer computer systems)\b/iu },

  { id: 'finance-banking', domainSlug: 'banking', pattern: /\b(financial institution|bank account|banking|accepts deposits|lending activities|do business with a bank)\b/iu },
  { id: 'finance-investment', domainSlug: 'investment', pattern: /\b(investment|investor|stock market|stock exchange|bondholder|shareholder|investment portfolio)\b/iu },
  { id: 'finance-accounting', domainSlug: 'accounting', pattern: /\b(accounting|bookkeeping|ledger|accountant|balance sheet|income statement|financial statement)\b/iu },
  { id: 'finance-taxation', domainSlug: 'taxation', pattern: /\b(taxation|income tax|taxpayer|tax revenue|tax return)\b/iu },
  { id: 'finance-budgeting', domainSlug: 'budgeting', pattern: /\b(budgeting|budget|allocate funds|budgetary)\b/iu },
  { id: 'finance-insurance', domainSlug: 'insurance', pattern: /\b(insurance|insurer|insured person|insurance policy|insurance premium)\b/iu },
  { id: 'finance-reporting', domainSlug: 'financial-reporting', pattern: /\b(financial report|annual report|balance sheet|income statement|financial statement)\b/iu },
  { id: 'finance-fees-and-payments', domainSlug: 'finance-accounting', pattern: /\b(price asked for a service|fee|payment|demand payment|amount charged|service charge)\b/iu },

  { id: 'marketing-digital', domainSlug: 'digital-marketing', pattern: /\b(digital marketing|online advertising|search engine optimization|social media marketing|search engine marketing)\b/iu },
  { id: 'marketing-advertising', domainSlug: 'advertising', pattern: /\b(advertisement|advertising|advertise|advertising campaign)\b/iu },
  { id: 'marketing-branding', domainSlug: 'branding', pattern: /\b(brand identity|branding|brand name|brand image)\b/iu },
  { id: 'marketing-sales', domainSlug: 'sales', pattern: /\b(sale of goods|selling goods|salesperson|sell goods|exchange of a commodity for money)\b/iu },
  { id: 'marketing-ecommerce', domainSlug: 'e-commerce', pattern: /\b(e-commerce|electronic commerce|online shopping|internet retail)\b/iu },
  { id: 'marketing-acquisition', domainSlug: 'customer-acquisition', pattern: /\b(customer acquisition|lead generation|sales prospect|acquire new customers)\b/iu },

  { id: 'hr-recruitment', domainSlug: 'recruitment', pattern: /\b(recruitment|recruit|hire an employee|job applicant|employment candidate)\b/iu },
  { id: 'hr-compensation', domainSlug: 'compensation', pattern: /\b(employee compensation|payroll|employee benefits|wages paid|salary paid)\b/iu },
  { id: 'hr-employee-management', domainSlug: 'employee-management', pattern: /\b(employee management|personnel management|staff management|workforce management)\b/iu },
  { id: 'hr-training', domainSlug: 'training', pattern: /\b(employee training|workplace training|professional development)\b/iu },
  { id: 'hr-workplace-relations', domainSlug: 'workplace-relations', pattern: /\b(labor relations|labour relations|workplace relations|industrial relations|colleague relationship)\b/iu },

  { id: 'education-academic-english', domainSlug: 'academic-english', pattern: /\b(academic|scholarly|academic study|university-level)\b/iu },
  { id: 'education-research', domainSlug: 'research', pattern: /\b(research|scientific investigation|systematic investigation)\b/iu },
  { id: 'education-literature', domainSlug: 'literature', pattern: /\b(literature|novel|poem|poetry|literary work)\b/iu },
  { id: 'education-academic-writing', domainSlug: 'academic-writing', pattern: /\b(academic writing|academic paper|dissertation|thesis|bibliography|citation)\b/iu },
  { id: 'education-teaching', domainSlug: 'teaching', pattern: /\b(teacher|teach|pupil|student|lesson|instruction|classroom)\b/iu },

  { id: 'health-anatomy', domainSlug: 'anatomy', pattern: /\b(anatomy|body part|human organ|body tissue|bone|muscle|nerve)\b/iu },
  { id: 'health-symptoms', domainSlug: 'symptoms', pattern: /\b(symptom|fever|cough|nausea|headache|medical pain)\b/iu },
  { id: 'health-diagnosis', domainSlug: 'diagnosis', pattern: /\b(diagnos|medical test|determine a disease|identify an illness)\w*\b/iu },
  { id: 'health-treatment', domainSlug: 'treatment', pattern: /\b(treatment|therapy|medication|medical procedure|medical care)\b/iu },
  { id: 'health-medical-equipment', domainSlug: 'medical-equipment', pattern: /\b(medical instrument|medical equipment|surgical instrument|diagnostic device)\b/iu },

  { id: 'engineering-mechanical', domainSlug: 'mechanical-engineering', pattern: /\b(mechanical engineering|mechanical device|machine component|mechanical system)\b/iu },
  { id: 'engineering-electrical', domainSlug: 'electrical-engineering', pattern: /\b(electrical engineering|electric circuit|electrical current|electrical power)\b/iu },
  { id: 'engineering-electronics', domainSlug: 'electronics', pattern: /\b(electronic circuit|electronics|semiconductor|microchip)\b/iu },
  { id: 'engineering-automation', domainSlug: 'automation', pattern: /\b(automation|automated process|industrial robot|control system)\b/iu },
  { id: 'engineering-manufacturing', domainSlug: 'manufacturing', pattern: /\b(manufacturing|manufacture goods|production process|factory production)\b/iu },
  { id: 'engineering-construction', domainSlug: 'construction', pattern: /\b(construction|building construction|civil engineering|building site)\b/iu },

  { id: 'other-legal', domainSlug: 'legal', pattern: /\b(legal|criminal law|criminal accusation|court|legislation|lawsuit|statute|lawyer)\b/iu },
  { id: 'other-logistics', domainSlug: 'logistics-supply-chain', pattern: /\b(logistics|supply chain|freight|shipment|warehouse|inventory management|distribution network)\b/iu },
  { id: 'other-customer-service', domainSlug: 'customer-service', pattern: /\b(customer service|customer support|service representative|complaint resolution)\b/iu },
  { id: 'other-science', domainSlug: 'science', pattern: /\b(scientific|physics|chemistry|biology|laboratory|scientific experiment)\b/iu },
  { id: 'other-hospitality-tourism', domainSlug: 'hospitality-tourism', pattern: /\b(hospitality|tourism|tourist|hotel|restaurant|catering|guest accommodation)\b/iu },
  { id: 'other-government', domainSlug: 'government-public-administration', pattern: /\b(government|public administration|civil service|municipal|state agency|public office)\b/iu },
];

const DOMAIN_TRANSLATION_RULES: DomainTranslationRule[] = [
  { id: 'it-server-vietnamese-translation', domainSlug: 'networking', pattern: /máy chủ/iu },
];

const EXAM_TAG_BY_SOURCE = new Map([
  ['New General Service List', 'general-communication'],
  ['New General Service List - Graded Reader', 'general-communication'],
  ['Business Service List', 'workplace-english'],
  ['TOEIC Service List', 'toeic'],
  ['New Academic Word List', 'academic-english'],
]);

const CEFRJ_URL = CEFRJ_SOURCE.url;
const CEFRJ_LICENSE_NOTE = 'CEFR-J Wordlist reuse permitted for research and commercial use with citation';
const WORD_POS_SEPARATOR = '\t';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredCell(row: Record<string, string>, name: string, context: string): string {
  const value = row[name]?.trim();
  if (!value) throw new Error(`${context}: missing required "${name}" value`);
  return value;
}

function csvRecords(contents: string, context: string): Record<string, string>[] {
  const lines = contents.replace(/^\uFEFF/u, '').split(/\r?\n/u);
  const headerLine = lines.shift();
  if (!headerLine) throw new Error(`${context}: CSV file is empty`);
  const headers = parseCsvColumns(headerLine).map((header) => header.trim());
  if (new Set(headers).size !== headers.length || headers.some((header) => !header)) {
    throw new Error(`${context}: CSV header contains an empty or duplicate column`);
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

export function normalizePartOfSpeech(value: string | null): string {
  if (!value) return '';
  const normalized = value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
  const aliases: Record<string, string> = {
    n: 'noun',
    v: 'verb',
    adj: 'adjective',
    a: 'adjective',
    adv: 'adverb',
    prep: 'preposition',
    pron: 'pronoun',
    conj: 'conjunction',
    det: 'determiner',
    art: 'article',
    interj: 'interjection',
    aux: 'auxiliary verb',
    auxiliary: 'auxiliary verb',
    modal: 'modal verb',
  };
  return aliases[normalized] ?? normalized;
}

export function cefrWordPosKey(headword: string, partOfSpeech: string | null): string {
  return `${normalizeHeadword(headword)}${WORD_POS_SEPARATOR}${normalizePartOfSpeech(partOfSpeech)}`;
}

function parseCefrLevel(value: string, context: string, allowed: readonly CefrLevel[]): CefrLevel {
  if (!CEFR_LEVELS.includes(value as CefrLevel) || !allowed.includes(value as CefrLevel)) {
    throw new Error(`${context}: unsupported CEFR label "${value}"`);
  }
  return value as CefrLevel;
}

export function parseCefrReferences(cefrjCsv: string, octanoveCsv: string): CefrReferences {
  const labelsByWordPos = new Map<string, CefrSourceLabel[]>();
  const sourceRowCounts: Record<string, number> = {};
  const missingPosRowCounts: Record<string, number> = {};
  const sources = [
    {
      rows: csvRecords(cefrjCsv, 'CEFR-J Wordlist 1.6'),
      columns: ['headword', 'pos', 'CEFR', 'CoreInventory 1', 'CoreInventory 2', 'Threshold'],
      source: CEFRJ_SOURCE,
      allowedLevels: ['A1', 'A2', 'B1', 'B2'] as const,
      labelName: 'CEFR-J Wordlist 1.6',
    },
    {
      rows: csvRecords(octanoveCsv, 'Octanove Vocabulary Profile C1/C2 1.0'),
      columns: ['headword', 'pos', 'CEFR', 'notes'],
      source: OCTANOVE_SOURCE,
      allowedLevels: ['C1', 'C2'] as const,
      labelName: 'Octanove Vocabulary Profile C1/C2 1.0',
    },
  ];

  for (const { rows, columns, source, allowedLevels, labelName } of sources) {
    if (rows.length === 0) throw new Error(`${labelName}: no data rows found`);
    missingPosRowCounts[labelName] = 0;
    const header = parseCsvColumns((labelName.startsWith('CEFR-J') ? cefrjCsv : octanoveCsv).replace(/^\uFEFF/u, '').split(/\r?\n/u)[0]!)
      .map((column) => column.trim());
    for (const column of columns) {
      if (!header.includes(column)) throw new Error(`${labelName}: required column "${column}" is missing`);
    }

    for (const [index, row] of rows.entries()) {
      const context = `${labelName}:${index + 2}`;
      const headword = requiredCell(row, 'headword', context);
      const partOfSpeech = row.pos?.trim() ?? '';
      const cefrLevel = parseCefrLevel(requiredCell(row, 'CEFR', context), context, allowedLevels);
      if (!partOfSpeech) {
        missingPosRowCounts[labelName] += 1;
        continue;
      }
      const categories = labelName.startsWith('CEFR-J')
        ? ['CoreInventory 1', 'CoreInventory 2', 'Threshold'].map((column) => row[column]?.trim() ?? '').filter(Boolean)
        : [];
      const label: CefrSourceLabel = {
        headword,
        partOfSpeech,
        cefrLevel,
        sourceName: source.name,
        sourceUrl: source.url,
        sourceVersion: source.version,
        sourceLicense: source.license,
        categories,
      };
      const key = cefrWordPosKey(headword, partOfSpeech);
      const existing = labelsByWordPos.get(key) ?? [];
      existing.push(label);
      labelsByWordPos.set(key, existing);
    }
    sourceRowCounts[labelName] = rows.length;
  }
  return { labelsByWordPos, sourceRowCounts, missingPosRowCounts };
}

function sourceDescription(labels: CefrSourceLabel[]): {
  sourceName: string | null;
  sourceUrl: string | null;
  sourceVersion: string | null;
  sourceLicense: string | null;
} {
  if (labels.length === 0) return { sourceName: null, sourceUrl: null, sourceVersion: null, sourceLicense: null };
  const unique = (values: string[]) => [...new Set(values)].sort().join('; ');
  return {
    sourceName: unique(labels.map(({ sourceName }) => sourceName)),
    sourceUrl: unique(labels.map(({ sourceUrl }) => sourceUrl)),
    sourceVersion: unique(labels.map(({ sourceVersion }) => sourceVersion)),
    sourceLicense: unique(labels.map(({ sourceLicense }) => sourceLicense)),
  };
}

function classificationEvidence(labels: CefrSourceLabel[], reason: string): Prisma.InputJsonObject {
  return {
    scope: 'exact normalized headword and part of speech; labels are not sense-level',
    reason,
    sourceLabels: labels.map((label) => ({
      headword: label.headword,
      partOfSpeech: label.partOfSpeech,
      cefrLevel: label.cefrLevel,
      sourceName: label.sourceName,
      sourceUrl: label.sourceUrl,
      sourceVersion: label.sourceVersion,
      sourceLicense: label.sourceLicense,
      categories: label.categories,
    })),
  };
}

export function buildCefrClassification(
  headword: string,
  partOfSpeech: string,
  references: CefrReferences,
): CefrClassificationDraft {
  const normalizedPos = normalizePartOfSpeech(partOfSpeech);
  const labels = references.labelsByWordPos.get(cefrWordPosKey(headword, normalizedPos)) ?? [];
  const levels = new Set(labels.map(({ cefrLevel }) => cefrLevel));
  const conflict = levels.size > 1;
  const sourceGroups = new Map<string, Set<CefrLevel>>();
  for (const label of labels) {
    const key = `${label.sourceName}\t${label.sourceVersion}`;
    const values = sourceGroups.get(key) ?? new Set<CefrLevel>();
    values.add(label.cefrLevel);
    sourceGroups.set(key, values);
  }
  const sourceConflict = [...sourceGroups.values()].some((values) => values.size > 1);
  const classified = labels.length > 0 && !conflict && !sourceConflict;
  const source = classified ? sourceDescription(labels) : sourceDescription([]);
  return {
    partOfSpeech: normalizedPos,
    cefrLevel: classified ? [...levels][0]! : null,
    classificationStatus: classified ? 'VERIFIED' : 'UNCLASSIFIED',
    confidence: null,
    evidence: classificationEvidence(
      labels,
      labels.length === 0
        ? 'No exact headword/POS match in the accepted CEFR reference lists'
        : conflict || sourceConflict
          ? 'Conflicting source labels; left unclassified rather than choosing a level'
          : 'Direct CEFR-J or Octanove headword/POS membership',
    ),
    ...source,
  };
}

function sourceCategories(
  headword: string,
  partOfSpeech: string | null,
  references: CefrReferences,
): string[] {
  return [...new Set((references.labelsByWordPos.get(cefrWordPosKey(headword, partOfSpeech)) ?? [])
    .filter(({ sourceName }) => sourceName === CEFRJ_SOURCE.name)
    .flatMap(({ categories }) => categories))];
}

function isCefrjHintApplicable(rule: DomainHintRule, categories: Set<string>, gloss: string): RegExpMatchArray | null {
  if (!rule.categories.some((category) => categories.has(category))) return null;
  return gloss.match(rule.pattern);
}

interface DomainMatch {
  domainSlug: string;
  confidence: number;
  ruleId: string;
  field: 'englishGloss' | 'translation';
  matchedText: string;
  categoryEvidence: string[];
}

function addDomainMatch(
  matches: Map<string, DomainMatch>,
  next: DomainMatch,
): void {
  const current = matches.get(next.domainSlug);
  if (!current || next.confidence > current.confidence || (next.confidence === current.confidence && next.ruleId < current.ruleId)) {
    matches.set(next.domainSlug, next);
  }
}

export function classifySenseDomains(
  sense: ClassificationSenseInput,
  headword: string,
  references: CefrReferences,
): DomainClassificationDraft[] {
  const gloss = sense.englishGloss?.normalize('NFKC') ?? '';
  const translation = sense.translation.normalize('NFKC');
  if (!gloss.trim() && !translation.trim()) return [];
  const categories = sourceCategories(headword, sense.partOfSpeech, references);
  const categorySet = new Set(categories);
  const matches = new Map<string, DomainMatch>();

  for (const rule of DOMAIN_HINT_RULES) {
    const match = isCefrjHintApplicable(rule, categorySet, gloss);
    if (!match) continue;
    addDomainMatch(matches, {
      domainSlug: rule.domainSlug,
      confidence: 0.9,
      ruleId: rule.id,
      field: 'englishGloss',
      matchedText: match[0],
      categoryEvidence: categories.filter((category) => rule.categories.includes(category)),
    });
  }
  for (const rule of DOMAIN_GLOSS_RULES) {
    if (!gloss) continue;
    const match = gloss.match(rule.pattern);
    if (!match) continue;
    addDomainMatch(matches, {
      domainSlug: rule.domainSlug,
      confidence: 0.85,
      ruleId: rule.id,
      field: 'englishGloss',
      matchedText: match[0],
      categoryEvidence: [],
    });
  }
  for (const rule of DOMAIN_TRANSLATION_RULES) {
    const match = translation.match(rule.pattern);
    if (!match) continue;
    addDomainMatch(matches, {
      domainSlug: rule.domainSlug,
      confidence: 0.75,
      ruleId: rule.id,
      field: 'translation',
      matchedText: match[0],
      categoryEvidence: [],
    });
  }

  const ordered = [...matches.values()].sort((left, right) =>
    right.confidence - left.confidence
    || left.domainSlug.localeCompare(right.domainSlug)
    || left.ruleId.localeCompare(right.ruleId));
  return ordered.map((match, index) => {
    const usesCefrj = match.categoryEvidence.length > 0;
    const evidenceFieldName = match.field === 'translation' ? 'Vietnamese translation' : 'English gloss';
    return {
      vocabularySenseId: sense.id,
      domainSlug: match.domainSlug,
      isPrimary: index === 0,
      classificationStatus: 'ESTIMATED',
      confidence: match.confidence,
      evidence: {
        scope: 'sense',
        field: match.field,
        ...(match.field === 'englishGloss' ? { englishGloss: gloss } : { translation }),
        matchedText: match.matchedText,
        ruleId: match.ruleId,
        confidenceMeaning: 'heuristic rule specificity score, not a calibrated probability',
        cefrjCategories: match.categoryEvidence,
      },
      sourceName: usesCefrj
        ? `${SOURCE_NAME}; ${CEFRJ_SOURCE.name}; VOTOI local lexical rules`
        : `${SOURCE_NAME} ${evidenceFieldName}; VOTOI local lexical rules`,
      sourceUrl: usesCefrj ? `${SOURCE_URL}; ${CEFRJ_URL}` : SOURCE_URL,
      sourceVersion: usesCefrj
        ? `${SOURCE_VERSION}; CEFR-J ${CEFRJ_SOURCE.version}; ${CLASSIFICATION_RULES_VERSION}`
        : `${SOURCE_VERSION}; ${CLASSIFICATION_RULES_VERSION}`,
      sourceLicense: usesCefrj
        ? `${SOURCE_LICENSE}; ${CEFRJ_LICENSE_NOTE}`
        : `${SOURCE_LICENSE} (derived sense evidence)`,
    };
  });
}

function topicSourceRecords(value: Prisma.JsonValue): Record<string, unknown>[] {
  if (value === null) return [];
  if (!Array.isArray(value)) throw new Error('VocabularyItem.topicSources must be a JSON array or null');
  return value.map((source, index) => {
    if (!isRecord(source)) throw new Error(`VocabularyItem.topicSources[${index}] must be an object`);
    return source;
  });
}

function requiredTopicSourceString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`A recognized list membership is missing its ${key}`);
  }
  return value;
}

export function buildExamTagAssignments(item: ClassificationItemInput): ExamTagAssignmentDraft[] {
  const grouped = new Map<string, {
    assignment: Omit<ExamTagAssignmentDraft, 'evidence'>;
    memberships: { topic: string | null; rank: number | null }[];
  }>();
  for (const source of topicSourceRecords(item.topicSources)) {
    const sourceName = source.sourceName;
    if (typeof sourceName !== 'string') continue;
    const tagId = EXAM_TAG_BY_SOURCE.get(sourceName);
    if (!tagId) continue;
    const sourceUrl = requiredTopicSourceString(source, 'sourceUrl');
    const sourceVersion = requiredTopicSourceString(source, 'sourceVersion');
    const sourceLicense = requiredTopicSourceString(source, 'sourceLicense');
    const key = JSON.stringify([tagId, sourceName, sourceVersion]);
    const existing = grouped.get(key);
    if (existing && (existing.assignment.sourceUrl !== sourceUrl || existing.assignment.sourceLicense !== sourceLicense)) {
      throw new Error(`Conflicting provenance for ${sourceName} ${sourceVersion} on "${item.word}"`);
    }
    const rank = typeof source.rank === 'number' && Number.isInteger(source.rank) ? source.rank : null;
    const topic = typeof source.topic === 'string' && source.topic.length ? source.topic : null;
    if (existing) {
      existing.memberships.push({ topic, rank });
      continue;
    }
    grouped.set(key, {
      assignment: {
        tagId,
        sourceName,
        sourceUrl,
        sourceVersion,
        sourceLicense,
        classificationStatus: 'VERIFIED',
        confidence: null,
      },
      memberships: [{ topic, rank }],
    });
  }
  return [...grouped.values()].map(({ assignment, memberships }) => ({
    ...assignment,
    evidence: {
      scope: 'headword list membership',
      headword: item.word,
      sourceMemberships: memberships,
      caveat: assignment.tagId === 'toeic'
        ? 'TOEIC Service List membership is a relevance signal, not an official ETS vocabulary endorsement'
        : assignment.tagId === 'academic-english'
          ? 'Academic list membership does not establish IELTS or TOEFL relevance'
          : null,
    },
  }));
}

export function buildCefrRowsForItem(
  item: ClassificationItemInput,
  references: CefrReferences,
): CefrClassificationDraft[] {
  const partsOfSpeech = new Set(
    (item.senses.length ? item.senses.map(({ partOfSpeech }) => partOfSpeech) : [item.partOfSpeech])
      .map((partOfSpeech) => normalizePartOfSpeech(partOfSpeech))
      .filter(Boolean),
  );
  if (partsOfSpeech.size === 0) partsOfSpeech.add('');
  return [...partsOfSpeech].sort().map((partOfSpeech) => buildCefrClassification(item.word, partOfSpeech, references));
}

export function buildDomainRowsForItem(
  item: ClassificationItemInput,
  references: CefrReferences,
): DomainClassificationDraft[] {
  return item.senses
    .flatMap((sense) => classifySenseDomains(sense, item.word, references))
    .sort((left, right) =>
      left.vocabularySenseId.localeCompare(right.vocabularySenseId)
      || left.domainSlug.localeCompare(right.domainSlug));
}
