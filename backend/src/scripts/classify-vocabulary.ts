import 'dotenv/config';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  buildCefrRowsForItem,
  buildDomainRowsForItem,
  buildExamTagAssignments,
  CEFR_LEVELS,
  CEFRJ_SOURCE,
  CLASSIFICATION_DATASET_KEY,
  CLASSIFICATION_RULES_VERSION,
  OCTANOVE_SOURCE,
  parseCefrReferences,
  type ClassificationItemInput,
  type CefrClassificationDraft,
  type DomainClassificationDraft,
  type ExamTagAssignmentDraft,
} from '../services/vocabularyClassification.js';

const BATCH_SIZE = 100;
const RELEASE_CHECKPOINT = `${CLASSIFICATION_DATASET_KEY}:20k-v1.0.0`;
const OCTANOVE_LABEL = `${OCTANOVE_SOURCE.name} 1.0`;
const EXPECTED_REFERENCE_ROWS = new Map([
  [`${CEFRJ_SOURCE.name} 1.6`, 7_801],
  [OCTANOVE_LABEL, 2_136],
]);
const EXPECTED_REFERENCE_HASHES = new Map([
  [`${CEFRJ_SOURCE.name} 1.6`, 'f09c31b46952cd472f061a07ad305affbe4ce2e05ad0577e74c6d14e68e0ab2d'],
  [OCTANOVE_LABEL, '18c33a407f2f89f7b8de9671c6d45fe3ea0bce45e7d2d7dcaab48d73e0f7b380'],
]);
const EXPECTED_MISSING_POS_ROWS = new Map([
  [`${CEFRJ_SOURCE.name} 1.6`, 0],
  [OCTANOVE_LABEL, 1],
]);
const prisma = new PrismaClient();

const itemSelect = {
  id: true,
  word: true,
  meaning: true,
  partOfSpeech: true,
  topicSources: true,
  senses: {
    orderBy: [{ sourceEntryId: 'asc' }, { senseIndex: 'asc' }],
    select: {
      id: true,
      partOfSpeech: true,
      translation: true,
      englishGloss: true,
    },
  },
} satisfies Prisma.VocabularyItemSelect;

type CatalogItem = Prisma.VocabularyItemGetPayload<{ select: typeof itemSelect }>;

interface Options {
  apply: boolean;
  cefrjFile: string;
  octanoveFile: string;
  reportOutput?: string;
}

interface ClassificationBundle {
  item: CatalogItem;
  cefr: CefrClassificationDraft[];
  domains: DomainClassificationDraft[];
  examTags: ExamTagAssignmentDraft[];
}

function parseOptions(args: string[]): Options {
  const values = new Map<string, string>();
  let apply = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (argument === '--apply') {
      apply = true;
      continue;
    }
    if (!argument.startsWith('--')) throw new Error(`Unexpected argument: ${argument}`);
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${argument}`);
    values.set(argument, value);
    index += 1;
  }
  const dataDirectory = path.resolve(process.cwd(), 'data', 'classification');
  const cefrjFile = path.resolve(values.get('--cefrj-file') ?? path.join(dataDirectory, 'cefrj-v1.6.csv'));
  const octanoveFile = path.resolve(values.get('--octanove-file') ?? path.join(dataDirectory, 'octanove-vocabulary-profile-c1c2-1.0.csv'));
  return {
    apply,
    cefrjFile,
    octanoveFile,
    ...(values.has('--report-output') ? { reportOutput: path.resolve(values.get('--report-output')!) } : {}),
  };
}

function hashContent(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sourceSnapshot(items: CatalogItem[]): string {
  const hash = createHash('sha256');
  for (const item of items) {
    hash.update(JSON.stringify([
      item.id,
      item.word,
      item.meaning,
      item.partOfSpeech,
      item.topicSources,
      item.senses.map((sense) => [sense.id, sense.partOfSpeech, sense.translation, sense.englishGloss]),
    ]));
    hash.update('\n');
  }
  return hash.digest('hex');
}

async function loadPublicCatalog(): Promise<CatalogItem[]> {
  return prisma.vocabularyItem.findMany({
    where: { ownerId: null, languageCode: 'en' },
    select: itemSelect,
    orderBy: { id: 'asc' },
  });
}

async function databaseBaseline() {
  const [users, privateVocabularyItems, progressRows] = await Promise.all([
    prisma.user.count(),
    prisma.vocabularyItem.count({ where: { ownerId: { not: null } } }),
    prisma.vocabularyProgress.count(),
  ]);
  return { users, privateVocabularyItems, progressRows };
}

async function verifyAppliedRows(bundles: ClassificationBundle[]) {
  const expected = {
    cefrRows: bundles.reduce((total, bundle) => total + bundle.cefr.length, 0),
    domainAssignments: bundles.reduce((total, bundle) => total + bundle.domains.length, 0),
    examTagAssignments: bundles.reduce((total, bundle) => total + bundle.examTags.length, 0),
  };
  const [cefrRows, domainAssignments, examTagAssignments, senseCefrRows, privateCefr, privateDomains, privateTags] = await Promise.all([
    prisma.vocabularyCefrClassification.count({ where: { vocabularyItem: { ownerId: null, languageCode: 'en' } } }),
    prisma.vocabularySenseDomainClassification.count({ where: { sourceVersion: { endsWith: CLASSIFICATION_RULES_VERSION }, vocabularySense: { vocabularyItem: { ownerId: null, languageCode: 'en' } } } }),
    prisma.vocabularyItemExamTagAssignment.count({ where: { vocabularyItem: { ownerId: null, languageCode: 'en' } } }),
    prisma.vocabularySenseCefrClassification.count(),
    prisma.vocabularyCefrClassification.count({ where: { vocabularyItem: { ownerId: { not: null } } } }),
    prisma.vocabularySenseDomainClassification.count({ where: { vocabularySense: { vocabularyItem: { ownerId: { not: null } } } } }),
    prisma.vocabularyItemExamTagAssignment.count({ where: { vocabularyItem: { ownerId: { not: null } } } }),
  ]);
  const actual = { cefrRows, domainAssignments, examTagAssignments };
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Stored classification counts differ from the manifest: expected ${JSON.stringify(expected)}, found ${JSON.stringify(actual)}`);
  }
  const privateLinkedClassifications = { cefrRows: privateCefr, domainAssignments: privateDomains, examTagAssignments: privateTags };
  if (Object.values(privateLinkedClassifications).some((count) => count !== 0)) {
    throw new Error(`Classification unexpectedly linked to private vocabulary: ${JSON.stringify(privateLinkedClassifications)}`);
  }
  return { ...actual, senseCefrRows, privateLinkedClassifications };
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

function summarize(
  bundles: ClassificationBundle[],
  domains: Array<{ id: string; slug: string; name: string; parentId: string | null }>,
  tags: Array<{ id: string; slug: string; name: string; tagType: string; description: string }>,
  hashes: {
    cefrj: string;
    octanove: string;
    catalog: string;
    manifest: string;
    missingPosRowCounts: Record<string, number>;
  },
  databaseApplied: boolean,
) {
  const cefrRows = bundles.flatMap((bundle) => bundle.cefr.map((row) => ({ itemId: bundle.item.id, word: bundle.item.word, row })));
  const domainRows = bundles.flatMap((bundle) => bundle.domains.map((row) => ({ itemId: bundle.item.id, word: bundle.item.word, row })));
  const tagRows = bundles.flatMap((bundle) => bundle.examTags.map((row) => ({ itemId: bundle.item.id, word: bundle.item.word, row })));
  const levelCounts = Object.fromEntries(CEFR_LEVELS.map((level) => [level, 0])) as Record<(typeof CEFR_LEVELS)[number], number>;
  const cefrStatusCounts = { VERIFIED: 0, ESTIMATED: 0, UNCLASSIFIED: 0 };
  const cefrLevelEntries = new Map<string, Set<string>>();
  const classifiedCefrEntries = new Set<string>();
  const cefrConflictBreakdown = { total: 0, withinSource: 0, acrossSources: 0, both: 0 };
  for (const { itemId, row } of cefrRows) {
    cefrStatusCounts[row.classificationStatus] += 1;
    if (row.cefrLevel) {
      levelCounts[row.cefrLevel] += 1;
      classifiedCefrEntries.add(itemId);
      const entries = cefrLevelEntries.get(row.cefrLevel) ?? new Set<string>();
      entries.add(itemId);
      cefrLevelEntries.set(row.cefrLevel, entries);
    }
    const sourceLabels = row.evidence.sourceLabels;
    if (Array.isArray(sourceLabels) && sourceLabels.length > 0 && row.classificationStatus === 'UNCLASSIFIED') {
      const levelsBySource = new Map<string, Set<string>>();
      for (const label of sourceLabels) {
        if (!isRecord(label) || typeof label.sourceName !== 'string' || typeof label.sourceVersion !== 'string'
          || typeof label.cefrLevel !== 'string') continue;
        const key = `${label.sourceName}\t${label.sourceVersion}`;
        const levels = levelsBySource.get(key) ?? new Set<string>();
        levels.add(label.cefrLevel);
        levelsBySource.set(key, levels);
      }
      const withinSource = [...levelsBySource.values()].some((levels) => levels.size > 1);
      const acrossSources = levelsBySource.size > 1 && new Set(
        [...levelsBySource.values()].flatMap((levels) => [...levels]),
      ).size > 1;
      cefrConflictBreakdown.total += 1;
      if (withinSource && acrossSources) cefrConflictBreakdown.both += 1;
      else if (withinSource) cefrConflictBreakdown.withinSource += 1;
      else if (acrossSources) cefrConflictBreakdown.acrossSources += 1;
    }
  }

  const domainById = new Map(domains.map((domain) => [domain.id, domain]));
  const rootFor = (slug: string): string => {
    const node = domains.find((domain) => domain.slug === slug);
    if (!node) throw new Error(`Classification refers to an unknown taxonomy slug: ${slug}`);
    if (!node.parentId) return node.slug;
    const parent = domainById.get(node.parentId);
    if (!parent) throw new Error(`Domain taxonomy has missing parent ${node.parentId}`);
    return parent.slug;
  };
  const domainCounts = new Map<string, { senseIds: Set<string>; itemIds: Set<string> }>();
  const classifiedSenseIds = new Set<string>();
  const primaryDomainEntryCounts = new Map<string, Set<string>>();
  for (const { itemId, row } of domainRows) {
    classifiedSenseIds.add(row.vocabularySenseId);
    for (const slug of [row.domainSlug, rootFor(row.domainSlug)]) {
      const counts = domainCounts.get(slug) ?? { senseIds: new Set<string>(), itemIds: new Set<string>() };
      counts.senseIds.add(row.vocabularySenseId);
      counts.itemIds.add(itemId);
      domainCounts.set(slug, counts);
    }
    if (row.isPrimary) {
      const root = rootFor(row.domainSlug);
      const entries = primaryDomainEntryCounts.get(root) ?? new Set<string>();
      entries.add(itemId);
      primaryDomainEntryCounts.set(root, entries);
    }
  }

  const examTagCounts = tags.map((tag) => {
    const matching = tagRows.filter(({ row }) => row.tagId === tag.id);
    return {
      slug: tag.slug,
      name: tag.name,
      type: tag.tagType,
      assignments: matching.length,
      uniqueHeadwords: new Set(matching.map(({ itemId }) => itemId)).size,
    };
  });
  const domainClassificationCounts = domains.map((domain) => {
    const counts = domainCounts.get(domain.slug);
    return {
      slug: domain.slug,
      name: domain.name,
      parentSlug: domain.parentId ? domainById.get(domain.parentId)?.slug ?? null : null,
      senses: counts?.senseIds.size ?? 0,
      headwords: counts?.itemIds.size ?? 0,
      primaryHeadwords: primaryDomainEntryCounts.get(domain.slug)?.size ?? 0,
    };
  });
  const itVocabularyBySubdomain = domainClassificationCounts.filter((domain) => domain.parentSlug === 'it-technology');
  const businessVocabularyBySubdomain = domainClassificationCounts.filter((domain) => domain.parentSlug === 'business-office');
  const reviewTerms = new Set(['bank', 'charge', 'network', 'server']);
  const lexicalTermReview = bundles
    .filter(({ item }) => reviewTerms.has(item.word.normalize('NFKC').toLowerCase()))
    .map(({ item, domains }) => ({
      word: item.word,
      senses: item.senses.map((sense) => ({
        partOfSpeech: sense.partOfSpeech,
        englishGloss: sense.englishGloss,
        translation: sense.translation,
        estimatedDomains: domains
          .filter((classification) => classification.vocabularySenseId === sense.id)
          .map(({ domainSlug, isPrimary, confidence }) => ({ domainSlug, isPrimary, confidence })),
      })),
    }));

  return {
    databaseApplied,
    classificationRulesVersion: CLASSIFICATION_RULES_VERSION,
    sourceFiles: {
      cefrJ: { name: CEFRJ_SOURCE.name, version: CEFRJ_SOURCE.version, license: CEFRJ_SOURCE.license, sha256: hashes.cefrj },
      octanove: { name: OCTANOVE_SOURCE.name, version: OCTANOVE_SOURCE.version, license: OCTANOVE_SOURCE.license, sha256: hashes.octanove },
      rowsMissingPartOfSpeech: hashes.missingPosRowCounts,
    },
    inputCatalogSha256: hashes.catalog,
    manifestSha256: hashes.manifest,
    publicVocabularyEntries: bundles.length,
    uniquePublicHeadwords: new Set(bundles.map(({ item }) => item.word.normalize('NFKC').toLowerCase())).size,
    cefr: {
      scope: 'headword plus part of speech; not sense-level',
      wordPosRows: cefrRows.length,
      verifiedWordPosRows: cefrStatusCounts.VERIFIED,
      estimatedWordPosRows: cefrStatusCounts.ESTIMATED,
      unclassifiedWordPosRows: cefrStatusCounts.UNCLASSIFIED,
      conflictingWordPosRows: cefrConflictBreakdown.total,
      conflictBreakdown: cefrConflictBreakdown,
      headwordsWithVerifiedLevels: classifiedCefrEntries.size,
      levelWordPosCounts: levelCounts,
      headwordsByLevel: Object.fromEntries(CEFR_LEVELS.map((level) => [level, cefrLevelEntries.get(level)?.size ?? 0])),
    },
    domains: {
      scope: 'sense-level; local rule matches are estimates, not verified expert labels',
      totalSenses: bundles.reduce((total, { item }) => total + item.senses.length, 0),
      classifiedSenses: classifiedSenseIds.size,
      unclassifiedSenses: bundles.reduce((total, { item }) => total + item.senses.length, 0) - classifiedSenseIds.size,
      uniqueHeadwordsWithDomain: new Set(domainRows.map(({ itemId }) => itemId)).size,
      assignmentCount: domainRows.length,
      classificationStatusCounts: { VERIFIED: 0, ESTIMATED: domainRows.length, UNCLASSIFIED: 0 },
      byDomain: domainClassificationCounts,
      itVocabularyBySubdomain,
      businessVocabularyBySubdomain,
      lexicalTermReview,
    },
    examAndLearningTags: {
      assignmentCount: tagRows.length,
      byTag: examTagCounts,
      notes: {
        toeic: 'TSL membership is a relevance signal, not an official ETS vocabulary endorsement.',
        ielts: 'No authoritative IELTS vocabulary list was used.',
        toefl: 'No authoritative TOEFL vocabulary list was used.',
      },
    },
    approvedReferenceRows: Object.fromEntries(EXPECTED_REFERENCE_ROWS),
  };
}

async function validateTaxonomy() {
  const [domains, tags] = await prisma.$transaction([
    prisma.vocabularyDomain.findMany({
      select: { id: true, slug: true, name: true, parentId: true },
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
    }),
    prisma.vocabularyExamTag.findMany({
      select: { id: true, slug: true, name: true, tagType: true, description: true },
      orderBy: { name: 'asc' },
    }),
  ]);
  if (domains.length < 84) throw new Error(`Expected at least 84 domain taxonomy nodes after migration, found ${domains.length}`);
  if (tags.length !== 6) throw new Error(`Expected 6 exam/learning tags after migration, found ${tags.length}`);
  return { domains, tags };
}

function makeBundles(items: CatalogItem[], references: ReturnType<typeof parseCefrReferences>): ClassificationBundle[] {
  return items.map((item) => {
    const input = classificationInput(item);
    return {
      item,
      cefr: buildCefrRowsForItem(input, references),
      domains: buildDomainRowsForItem(input, references),
      examTags: buildExamTagAssignments(input),
    };
  });
}

function bundleManifestHash(
  bundles: ClassificationBundle[],
  sourceHashes: { cefrj: string; octanove: string; catalog: string },
): string {
  const hash = createHash('sha256');
  hash.update(CLASSIFICATION_RULES_VERSION);
  hash.update(JSON.stringify(sourceHashes));
  for (const bundle of bundles) {
    hash.update(JSON.stringify({
      itemId: bundle.item.id,
      cefr: bundle.cefr,
      domains: bundle.domains,
      examTags: bundle.examTags,
    }));
    hash.update('\n');
  }
  return hash.digest('hex');
}

function getCreateManyCefrData(bundles: ClassificationBundle[]): Prisma.VocabularyCefrClassificationCreateManyInput[] {
  const updatedAt = new Date();
  return bundles.flatMap(({ item, cefr }) => cefr.map((row) => ({
    vocabularyItemId: item.id,
    partOfSpeech: row.partOfSpeech,
    cefrLevel: row.cefrLevel,
    classificationStatus: row.classificationStatus,
    confidence: row.confidence,
    evidence: row.evidence,
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    sourceVersion: row.sourceVersion,
    sourceLicense: row.sourceLicense,
    updatedAt,
  })));
}

function getCreateManyDomainData(
  bundles: ClassificationBundle[],
  domainIdBySlug: Map<string, string>,
): Prisma.VocabularySenseDomainClassificationCreateManyInput[] {
  const updatedAt = new Date();
  return bundles.flatMap(({ domains }) => domains.map((row) => {
    const domainId = domainIdBySlug.get(row.domainSlug);
    if (!domainId) throw new Error(`Migration did not seed domain slug "${row.domainSlug}"`);
    return {
      vocabularySenseId: row.vocabularySenseId,
      domainId,
      isPrimary: row.isPrimary,
      classificationStatus: row.classificationStatus,
      confidence: row.confidence,
      evidence: row.evidence,
      sourceName: row.sourceName,
      sourceUrl: row.sourceUrl,
      sourceVersion: row.sourceVersion,
      sourceLicense: row.sourceLicense,
      updatedAt,
    };
  }));
}

function getCreateManyTagData(
  bundles: ClassificationBundle[],
  tagIds: Set<string>,
): Prisma.VocabularyItemExamTagAssignmentCreateManyInput[] {
  const updatedAt = new Date();
  return bundles.flatMap(({ item, examTags }) => examTags.map((row) => {
    if (!tagIds.has(row.tagId)) throw new Error(`Migration did not seed exam/learning tag "${row.tagId}"`);
    return {
      vocabularyItemId: item.id,
      tagId: row.tagId,
      sourceName: row.sourceName,
      sourceUrl: row.sourceUrl,
      sourceVersion: row.sourceVersion,
      sourceLicense: row.sourceLicense,
      classificationStatus: row.classificationStatus,
      confidence: row.confidence,
      evidence: row.evidence,
      updatedAt,
    };
  }));
}

async function applyBundles(
  bundles: ClassificationBundle[],
  manifestHash: string,
  domainIdBySlug: Map<string, string>,
  tagIds: Set<string>,
): Promise<void> {
  const previous = await prisma.vocabularyClassificationCheckpoint.findUnique({
    where: { datasetKey: RELEASE_CHECKPOINT },
  });
  if (previous && previous.manifestHash !== manifestHash) {
    throw new Error('Classification checkpoint hash differs from current sources/data; refusing to overwrite prior classifications');
  }
  if (previous?.status === 'completed') {
    if (previous.processedCount !== bundles.length || previous.targetCount !== bundles.length) {
      throw new Error('Completed classification checkpoint does not match the current public catalog count');
    }
    console.log(`Classification already complete: ${previous.processedCount} public entries.`);
    return;
  }
  if (!previous) {
    // Classification rows use stable natural keys. An upgrade adds only missing
    // assignments; earlier reviewed labels and source-specific enrichment survive.
    await prisma.vocabularyClassificationCheckpoint.create({
      data: {
        datasetKey: RELEASE_CHECKPOINT,
        sourceVersion: CLASSIFICATION_RULES_VERSION,
        manifestHash,
        targetCount: bundles.length,
        processedCount: 0,
        status: 'in_progress',
        updatedAt: new Date(),
      },
    });
  }

  const checkpoint = previous?.processedCount ?? 0;
  if (checkpoint > bundles.length) throw new Error('Classification checkpoint exceeds the current catalog size');
  for (let start = checkpoint; start < bundles.length; start += BATCH_SIZE) {
    const batch = bundles.slice(start, start + BATCH_SIZE);
    const processedCount = start + batch.length;
    const completed = processedCount === bundles.length;
    const updatedAt = new Date();
    await prisma.$transaction(async (transaction) => {
      const cefrRows = getCreateManyCefrData(batch);
      const domainRows = getCreateManyDomainData(batch, domainIdBySlug);
      const tagRows = getCreateManyTagData(batch, tagIds);
      if (cefrRows.length) await transaction.vocabularyCefrClassification.createMany({ data: cefrRows, skipDuplicates: true });
      if (domainRows.length) await transaction.vocabularySenseDomainClassification.createMany({ data: domainRows, skipDuplicates: true });
      if (tagRows.length) await transaction.vocabularyItemExamTagAssignment.createMany({ data: tagRows, skipDuplicates: true });
      await transaction.vocabularyClassificationCheckpoint.update({
        where: { datasetKey: RELEASE_CHECKPOINT },
        data: {
          processedCount,
          status: completed ? 'completed' : 'in_progress',
          completedAt: completed ? updatedAt : null,
          updatedAt,
        },
      });
    });
    console.log(`Classified ${processedCount}/${bundles.length} public vocabulary entries.`);
  }
}

async function writeReport(report: object, outputPath?: string): Promise<void> {
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (outputPath) {
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, json, 'utf8');
    console.log(`Classification report written to ${outputPath}`);
  }
  console.log(json);
}

async function main(): Promise<void> {
  try {
    const options = parseOptions(process.argv.slice(2));
    const [cefrjBytes, octanoveBytes] = await Promise.all([
      readFile(options.cefrjFile),
      readFile(options.octanoveFile),
    ]);
    const cefrjHash = hashContent(cefrjBytes);
    const octanoveHash = hashContent(octanoveBytes);
    const actualReferenceHashes = new Map([
      [`${CEFRJ_SOURCE.name} 1.6`, cefrjHash],
      [OCTANOVE_LABEL, octanoveHash],
    ]);
    for (const [source, expected] of EXPECTED_REFERENCE_HASHES) {
      if (actualReferenceHashes.get(source) !== expected) {
        throw new Error(`${source}: reference file SHA-256 does not match the pinned source version`);
      }
    }
    const references = parseCefrReferences(cefrjBytes.toString('utf8'), octanoveBytes.toString('utf8'));
    for (const [source, expected] of EXPECTED_REFERENCE_ROWS) {
      if (references.sourceRowCounts[source] !== expected) {
        throw new Error(`${source}: expected ${expected} pinned data rows, found ${references.sourceRowCounts[source] ?? 0}`);
      }
    }
    for (const [source, expected] of EXPECTED_MISSING_POS_ROWS) {
      if (references.missingPosRowCounts[source] !== expected) {
        throw new Error(`${source}: expected ${expected} rows without part of speech, found ${references.missingPosRowCounts[source] ?? 0}`);
      }
    }
    const items = await loadPublicCatalog();
    if (items.length < 10_000) throw new Error(`Expected at least 10,000 public English entries, found ${items.length}`);
    const catalogHash = sourceSnapshot(items);
    const sourceHashes = {
      cefrj: cefrjHash,
      octanove: octanoveHash,
      catalog: catalogHash,
    };
    const bundles = makeBundles(items, references);
    const manifestHash = bundleManifestHash(bundles, sourceHashes);
    const { domains, tags } = await validateTaxonomy();
    const domainIdBySlug = new Map(domains.map(({ id, slug }) => [slug, id]));
    const tagIds = new Set(tags.map(({ id }) => id));
    const before = await databaseBaseline();
    if (options.apply) await applyBundles(bundles, manifestHash, domainIdBySlug, tagIds);
    const afterItems = options.apply ? await loadPublicCatalog() : items;
    const after = options.apply ? await databaseBaseline() : before;
    const finalCatalogHash = sourceSnapshot(afterItems);
    if (catalogHash !== finalCatalogHash) throw new Error('Vocabulary words or translations changed during classification');
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('User accounts, personal vocabulary, or learning progress changed during classification');
    const report = summarize(
      bundles,
      domains,
      tags,
      {
        cefrj: sourceHashes.cefrj,
        octanove: sourceHashes.octanove,
        catalog: catalogHash,
        manifest: manifestHash,
        missingPosRowCounts: references.missingPosRowCounts,
      },
      options.apply,
    );
    if (options.apply) {
      const checkpoint = await prisma.vocabularyClassificationCheckpoint.findUnique({
        where: { datasetKey: RELEASE_CHECKPOINT },
        select: { status: true, processedCount: true, targetCount: true },
      });
      if (checkpoint?.status !== 'completed' || checkpoint.processedCount !== bundles.length || checkpoint.targetCount !== bundles.length) {
        throw new Error('Classification checkpoint did not complete all public vocabulary batches');
      }
    }
    const databaseRows = options.apply ? await verifyAppliedRows(bundles) : null;
    await writeReport({
      ...report,
      databaseRows,
      integrityChecks: {
        publicWordAndTranslationContentUnchanged: true,
        userAccountsPrivateVocabularyAndProgressUnchanged: true,
        databaseBaseline: before,
      },
    }, options.reportOutput);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
