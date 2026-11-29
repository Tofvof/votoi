import 'dotenv/config';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  buildProfessionalDomainRowsForItem,
  ONET_DOMAIN_SOURCE,
  parseOnetDomainReferences,
  professionalDomainSourceMetadata,
  PROFESSIONAL_DOMAIN_RULES_VERSION,
} from '../services/professionalDomainEnrichment.js';
import type { ClassificationItemInput, DomainClassificationDraft } from '../services/vocabularyClassification.js';

const BATCH_SIZE = 100;
const DATASET_KEY = 'votoi-professional-domain-enrichment-v1';
const EXPECTED_SOURCE = {
  softwareRows: 31_821,
  softwareSha256: '6aabb96b464288db849580e6510530efff3f80e25dde2bb23f1fc36bb526b016',
  knowledgeRows: 60_060,
  knowledgeSha256: '88092e17d16096cdebe292fee4389deb460edda24ae8b4637212c69c71562f55',
};
const PILOT_WORDS = new Set([
  'accounting',
  'budget',
  'charge',
  'cloud',
  'database',
  'invoice',
  'leadership',
  'network',
  'port',
  'presentation',
  'procurement',
  'recruitment',
  'server',
]);
const REQUIRED_DOMAIN_SLUGS = [
  'business-human-resources',
  'business-recruitment',
  'business-finance-accounting',
  'business-marketing-sales',
  'business-customer-service',
  'business-procurement',
  'business-logistics-supply-chain',
  'linux',
  'windows-server',
  'aws-azure',
  'devops',
  'ci-cd',
  'docker-containers',
  'kubernetes',
  'virtualization',
  'monitoring-observability',
  'software-engineering',
  'meetings',
  'management',
  'administration',
  'contracts',
  'databases',
  'systems-administration',
  'transportation',
];
const prisma = new PrismaClient();

const itemSelect = {
  id: true,
  word: true,
  meaning: true,
  partOfSpeech: true,
  topicSources: true,
  senses: {
    select: {
      id: true,
      partOfSpeech: true,
      translation: true,
      englishGloss: true,
      domainClassifications: {
        select: {
          classificationStatus: true,
          domain: { select: { slug: true } },
        },
      },
    },
    orderBy: [{ sourceEntryId: 'asc' }, { senseIndex: 'asc' }],
  },
} satisfies Prisma.VocabularyItemSelect;

type CatalogItem = Prisma.VocabularyItemGetPayload<{ select: typeof itemSelect }>;

interface Options {
  softwareFile: string;
  knowledgeFile: string;
  apply: boolean;
  pilot: boolean;
  reportOutput?: string;
}

interface Baseline {
  users: number;
  privateVocabularyItems: number;
  progressRows: number;
  domainRows: number;
  cefrHash: string;
  primaryDomainHash: string;
}

function parseOptions(args: string[]): Options {
  const values = new Map<string, string>();
  let apply = false;
  let pilot = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (argument === '--apply') {
      apply = true;
      continue;
    }
    if (argument === '--pilot') {
      pilot = true;
      continue;
    }
    if (!argument.startsWith('--')) throw new Error(`Unexpected argument: ${argument}`);
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${argument}`);
    values.set(argument, value);
    index += 1;
  }
  if (pilot && apply) throw new Error('--pilot is read-only and cannot be combined with --apply');
  const softwareFile = values.get('--software-file');
  const knowledgeFile = values.get('--knowledge-file');
  if (!softwareFile || !knowledgeFile) {
    throw new Error('Provide --software-file and --knowledge-file from the official O*NET 31.0 CSV release');
  }
  return {
    softwareFile: path.resolve(softwareFile),
    knowledgeFile: path.resolve(knowledgeFile),
    apply,
    pilot,
    ...(values.has('--report-output') ? { reportOutput: path.resolve(values.get('--report-output')!) } : {}),
  };
}

function hashContent(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function hashJson(value: unknown): string {
  return hashContent(JSON.stringify(value));
}

function normalizeHeadword(word: string): string {
  return word.normalize('NFKC').toLocaleLowerCase('en-US').trim();
}

function inputSnapshot(items: CatalogItem[]): string {
  const hash = createHash('sha256');
  for (const item of items) {
    hash.update(JSON.stringify([
      item.id,
      item.word,
      item.meaning,
      item.partOfSpeech,
      item.topicSources,
      item.senses.map((sense) => [
        sense.id,
        sense.partOfSpeech,
        sense.translation,
        sense.englishGloss,
      ]),
    ]));
    hash.update('\n');
  }
  return hash.digest('hex');
}

function classificationInput(item: CatalogItem): ClassificationItemInput {
  return {
    id: item.id,
    word: item.word,
    partOfSpeech: item.partOfSpeech,
    topicSources: item.topicSources,
    senses: item.senses,
  };
}

async function loadPublicCatalog(): Promise<CatalogItem[]> {
  return prisma.vocabularyItem.findMany({
    where: { ownerId: null, languageCode: 'en' },
    select: itemSelect,
    orderBy: { id: 'asc' },
  });
}

async function loadBaseline(): Promise<Baseline> {
  const [users, privateVocabularyItems, progressRows, domainRows, wordPosCefr, senseCefr, primaryDomains] = await Promise.all([
    prisma.user.count(),
    prisma.vocabularyItem.count({ where: { ownerId: { not: null } } }),
    prisma.vocabularyProgress.count(),
    prisma.vocabularySenseDomainClassification.count(),
    prisma.vocabularyCefrClassification.findMany({
      select: {
        id: true,
        vocabularyItemId: true,
        partOfSpeech: true,
        cefrLevel: true,
        classificationStatus: true,
        confidence: true,
        evidence: true,
        sourceName: true,
        sourceUrl: true,
        sourceVersion: true,
        sourceLicense: true,
      },
      orderBy: [{ vocabularyItemId: 'asc' }, { partOfSpeech: 'asc' }],
    }),
    prisma.vocabularySenseCefrClassification.findMany({
      select: {
        vocabularySenseId: true,
        cefrLevel: true,
        classificationStatus: true,
        confidence: true,
        evidence: true,
        sourceName: true,
        sourceUrl: true,
        sourceVersion: true,
        sourceLicense: true,
      },
      orderBy: { vocabularySenseId: 'asc' },
    }),
    prisma.vocabularySenseDomainClassification.findMany({
      where: { isPrimary: true },
      select: {
        vocabularySenseId: true,
        domainId: true,
        classificationStatus: true,
        confidence: true,
        evidence: true,
        sourceName: true,
        sourceUrl: true,
        sourceVersion: true,
        sourceLicense: true,
      },
      orderBy: [{ vocabularySenseId: 'asc' }, { domainId: 'asc' }],
    }),
  ]);
  return {
    users,
    privateVocabularyItems,
    progressRows,
    domainRows,
    cefrHash: hashJson({ wordPosCefr, senseCefr }),
    primaryDomainHash: hashJson(primaryDomains),
  };
}

async function validateTaxonomy() {
  const domains = await prisma.vocabularyDomain.findMany({
    select: { id: true, slug: true, name: true, parentId: true },
    orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
  });
  const domainIdBySlug = new Map(domains.map(({ id, slug }) => [slug, id]));
  const missing = REQUIRED_DOMAIN_SLUGS.filter((slug) => !domainIdBySlug.has(slug));
  if (missing.length) throw new Error(`Professional-domain migration is missing required taxonomy slugs: ${missing.join(', ')}`);
  return { domains, domainIdBySlug };
}

function makeDomainRows(items: CatalogItem[], references: ReturnType<typeof parseOnetDomainReferences>) {
  return items
    .flatMap((item) => buildProfessionalDomainRowsForItem(classificationInput(item), references)
      .map((row) => ({ item, row })))
    .sort((left, right) =>
      left.row.vocabularySenseId.localeCompare(right.row.vocabularySenseId)
      || left.row.domainSlug.localeCompare(right.row.domainSlug));
}

function makeManifestHash(rows: Array<{ item: CatalogItem; row: DomainClassificationDraft }>, inputHash: string, hashes: { software: string; knowledge: string }): string {
  const hash = createHash('sha256');
  hash.update(PROFESSIONAL_DOMAIN_RULES_VERSION);
  hash.update(JSON.stringify({ inputHash, ...hashes }));
  for (const { item, row } of rows) {
    hash.update(JSON.stringify({ itemId: item.id, row }));
    hash.update('\n');
  }
  return hash.digest('hex');
}

async function applyDomainRows(
  rows: Array<{ item: CatalogItem; row: DomainClassificationDraft }>,
  manifestHash: string,
  domainIdBySlug: Map<string, string>,
): Promise<number> {
  const previous = await prisma.vocabularyClassificationCheckpoint.findUnique({ where: { datasetKey: DATASET_KEY } });
  if (previous && previous.manifestHash !== manifestHash) {
    throw new Error('Enrichment checkpoint differs from current source/catalog/rules; refusing to overwrite or mix classifications');
  }
  if (previous?.status === 'completed') {
    if (previous.processedCount !== rows.length || previous.targetCount !== rows.length) {
      throw new Error('Completed enrichment checkpoint does not match the current assignment count');
    }
    console.log(`Professional-domain enrichment already complete: ${rows.length} candidate assignments.`);
    return 0;
  }
  if (!previous) {
    await prisma.vocabularyClassificationCheckpoint.create({
      data: {
        datasetKey: DATASET_KEY,
        sourceVersion: `${ONET_DOMAIN_SOURCE.version}; ${PROFESSIONAL_DOMAIN_RULES_VERSION}`,
        manifestHash,
        targetCount: rows.length,
        processedCount: 0,
        status: rows.length ? 'in_progress' : 'completed',
        completedAt: rows.length ? null : new Date(),
        updatedAt: new Date(),
      },
    });
  }
  const checkpoint = previous?.processedCount ?? 0;
  if (checkpoint > rows.length) throw new Error('Enrichment checkpoint exceeds the current assignment count');
  let inserted = 0;
  for (let start = checkpoint; start < rows.length; start += BATCH_SIZE) {
    const batch = rows.slice(start, start + BATCH_SIZE);
    const processedCount = start + batch.length;
    const updatedAt = new Date();
    const insertCount = await prisma.$transaction(async (transaction) => {
      const data: Prisma.VocabularySenseDomainClassificationCreateManyInput[] = batch.map(({ row }) => {
        const domainId = domainIdBySlug.get(row.domainSlug);
        if (!domainId) throw new Error(`Professional-domain migration did not seed "${row.domainSlug}"`);
        return {
          vocabularySenseId: row.vocabularySenseId,
          domainId,
          isPrimary: false,
          classificationStatus: row.classificationStatus,
          confidence: row.confidence,
          evidence: row.evidence,
          sourceName: row.sourceName,
          sourceUrl: row.sourceUrl,
          sourceVersion: row.sourceVersion,
          sourceLicense: row.sourceLicense,
          updatedAt,
        };
      });
      const created = await transaction.vocabularySenseDomainClassification.createMany({
        data,
        skipDuplicates: true,
      });
      await transaction.vocabularyClassificationCheckpoint.update({
        where: { datasetKey: DATASET_KEY },
        data: {
          processedCount,
          status: processedCount === rows.length ? 'completed' : 'in_progress',
          completedAt: processedCount === rows.length ? updatedAt : null,
          updatedAt,
        },
      });
      return created.count;
    });
    inserted += insertCount;
    console.log(`Processed ${processedCount}/${rows.length} professional-domain assignments.`);
  }
  return inserted;
}

function summarizeRows(
  rows: Array<{ item: CatalogItem; row: DomainClassificationDraft }>,
  domains: Array<{ slug: string; name: string; parentId: string | null }>,
) {
  const counts = new Map<string, { senses: Set<string>; headwords: Set<string> }>();
  for (const { item, row } of rows) {
    const entry = counts.get(row.domainSlug) ?? { senses: new Set<string>(), headwords: new Set<string>() };
    entry.senses.add(row.vocabularySenseId);
    entry.headwords.add(item.id);
    counts.set(row.domainSlug, entry);
  }
  return domains
    .filter(({ slug }) => counts.has(slug))
    .map(({ slug, name, parentId }) => ({
      slug,
      name,
      parentSlug: parentId ? domains.find((domain) => domain.slug === parentId)?.slug ?? null : null,
      senses: counts.get(slug)!.senses.size,
      headwords: counts.get(slug)!.headwords.size,
    }));
}

function candidateReview(rows: Array<{ item: CatalogItem; row: DomainClassificationDraft }>) {
  return rows.map(({ item, row }) => {
    const sense = item.senses.find(({ id }) => id === row.vocabularySenseId);
    if (!sense) throw new Error(`Missing input sense ${row.vocabularySenseId} during report generation`);
    const matchedText = row.evidence.matchedText;
    const ruleId = row.evidence.ruleId;
    return {
      word: item.word,
      partOfSpeech: sense.partOfSpeech,
      translation: sense.translation,
      englishGloss: sense.englishGloss,
      existingDomains: sense.domainClassifications.map(({ domain, classificationStatus }) => ({
        slug: domain.slug,
        status: classificationStatus,
      })),
      proposedDomain: row.domainSlug,
      status: row.classificationStatus,
      confidence: row.confidence,
      ...(typeof matchedText === 'string' ? { matchedText } : {}),
      ...(typeof ruleId === 'string' ? { ruleId } : {}),
    };
  });
}

function pilotReview(items: CatalogItem[], rows: Array<{ item: CatalogItem; row: DomainClassificationDraft }>) {
  const rowsBySense = new Map<string, string[]>();
  for (const { row } of rows) {
    const slugs = rowsBySense.get(row.vocabularySenseId) ?? [];
    slugs.push(row.domainSlug);
    rowsBySense.set(row.vocabularySenseId, slugs);
  }
  return items.filter((item) => PILOT_WORDS.has(normalizeHeadword(item.word))).map((item) => ({
    word: item.word,
    senses: item.senses.map((sense) => ({
      partOfSpeech: sense.partOfSpeech,
      translation: sense.translation,
      englishGloss: sense.englishGloss,
      existingDomains: sense.domainClassifications.map(({ domain, classificationStatus }) => ({
        slug: domain.slug,
        status: classificationStatus,
      })),
      proposedDomains: rowsBySense.get(sense.id) ?? [],
    })),
  }));
}

async function writeReport(report: object, outputPath?: string): Promise<void> {
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (outputPath) {
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, json, 'utf8');
    console.log(`Enrichment report written to ${outputPath}`);
  }
  console.log(json);
}

async function main(): Promise<void> {
  try {
    const options = parseOptions(process.argv.slice(2));
    const [softwareBytes, knowledgeBytes] = await Promise.all([
      readFile(options.softwareFile),
      readFile(options.knowledgeFile),
    ]);
    const softwareHash = hashContent(softwareBytes);
    const knowledgeHash = hashContent(knowledgeBytes);
    if (softwareHash !== EXPECTED_SOURCE.softwareSha256) {
      throw new Error(`O*NET software_skills.csv SHA-256 mismatch: expected ${EXPECTED_SOURCE.softwareSha256}, found ${softwareHash}`);
    }
    if (knowledgeHash !== EXPECTED_SOURCE.knowledgeSha256) {
      throw new Error(`O*NET knowledge.csv SHA-256 mismatch: expected ${EXPECTED_SOURCE.knowledgeSha256}, found ${knowledgeHash}`);
    }
    const references = parseOnetDomainReferences(softwareBytes.toString('utf8'), knowledgeBytes.toString('utf8'));
    if (references.softwareRows !== EXPECTED_SOURCE.softwareRows) {
      throw new Error(`O*NET software_skills.csv expected ${EXPECTED_SOURCE.softwareRows} rows, found ${references.softwareRows}`);
    }
    if (references.knowledgeRows !== EXPECTED_SOURCE.knowledgeRows) {
      throw new Error(`O*NET knowledge.csv expected ${EXPECTED_SOURCE.knowledgeRows} rows, found ${references.knowledgeRows}`);
    }

    const allItems = await loadPublicCatalog();
    const normalizedWords = allItems.map(({ word }) => normalizeHeadword(word));
    if (allItems.length < 10_000) throw new Error(`Expected at least 10,000 public English entries, found ${allItems.length}`);
    if (new Set(normalizedWords).size !== normalizedWords.length) throw new Error('Public English catalog contains duplicate normalized headwords');
    const catalogItems = options.pilot
      ? allItems.filter((item) => PILOT_WORDS.has(normalizeHeadword(item.word)))
      : allItems;
    const before = await loadBaseline();
    const catalogHash = inputSnapshot(allItems);
    const candidates = makeDomainRows(catalogItems, references);
    const { domains, domainIdBySlug } = await validateTaxonomy();
    const manifestHash = makeManifestHash(candidates, catalogHash, { software: softwareHash, knowledge: knowledgeHash });
    const inserted = options.apply
      ? await applyDomainRows(candidates, manifestHash, domainIdBySlug)
      : 0;

    const afterItems = options.apply ? await loadPublicCatalog() : allItems;
    const after = options.apply ? await loadBaseline() : before;
    if (catalogHash !== inputSnapshot(afterItems)) throw new Error('Vocabulary words or translations changed during enrichment');
    if (before.users !== after.users
      || before.privateVocabularyItems !== after.privateVocabularyItems
      || before.progressRows !== after.progressRows) {
      throw new Error('User accounts, private vocabulary, or learning progress changed during enrichment');
    }
    if (before.cefrHash !== after.cefrHash) throw new Error('CEFR classifications changed during domain enrichment');
    if (before.primaryDomainHash !== after.primaryDomainHash) throw new Error('Existing primary domain classifications changed during enrichment');
    if (after.domainRows !== before.domainRows + inserted) {
      throw new Error(`Unexpected domain row count delta: expected ${inserted}, observed ${after.domainRows - before.domainRows}`);
    }
    if (options.apply) {
      const checkpoint = await prisma.vocabularyClassificationCheckpoint.findUnique({ where: { datasetKey: DATASET_KEY } });
      if (checkpoint?.status !== 'completed' || checkpoint.processedCount !== candidates.length || checkpoint.targetCount !== candidates.length) {
        throw new Error('Professional-domain enrichment checkpoint did not complete all assignment batches');
      }
    }

    const review = options.pilot ? pilotReview(catalogItems, candidates) : undefined;
    const report = {
      dryRun: !options.apply,
      pilot: options.pilot,
      rulesVersion: PROFESSIONAL_DOMAIN_RULES_VERSION,
      source: {
        ...professionalDomainSourceMetadata(references),
        softwareCsvSha256: softwareHash,
        knowledgeCsvSha256: knowledgeHash,
        attribution: 'This page includes information from the O*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration, used under CC BY 4.0. VOTOI modified the data by applying local sense-matching rules; USDOL/ETA has not approved or endorsed these modifications.',
      },
      publicCatalogHeadwords: allItems.length,
      publicCatalogSenses: allItems.reduce((sum, item) => sum + item.senses.length, 0),
      processedHeadwords: catalogItems.length,
      uniqueCandidateSenses: new Set(candidates.map(({ row }) => row.vocabularySenseId)).size,
      candidateAssignments: candidates.length,
      classificationStatusCounts: { VERIFIED: 0, ESTIMATED: candidates.length, UNCLASSIFIED: 0 },
      bySubdomain: summarizeRows(candidates, domains),
      candidateReview: candidateReview(candidates),
      inputCatalogSha256: catalogHash,
      manifestSha256: manifestHash,
      database: options.apply ? {
        insertedAssignments: inserted,
        totalDomainAssignments: after.domainRows,
        completedCheckpoint: DATASET_KEY,
      } : null,
      integrityChecks: {
        publicWordAndTranslationContentUnchanged: true,
        allCefrRowsUnchanged: true,
        existingPrimaryDomainRowsUnchanged: true,
        userAccountsPrivateVocabularyAndProgressUnchanged: true,
        databaseBaseline: before,
      },
      ...(review ? { pilotReview: review } : {}),
    };
    await writeReport(report, options.reportOutput);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
