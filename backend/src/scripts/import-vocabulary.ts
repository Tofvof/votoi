import 'dotenv/config';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  SOURCE_KEY_PREFIX,
  SOURCE_NAME,
  SOURCE_LICENSE,
  SOURCE_URL,
  SOURCE_VERSION,
  type CatalogWord,
  inputFingerprint,
  loadCatalog,
  manifestHash,
  selectCatalogWords,
  senseSourceMetadata,
  summarizeCatalog,
  topicSourcesJson,
} from '../services/vocabularyCatalog.js';

const BATCH_SIZE = 100;
const RELEASE_HASH = '112416f8651bd6dc95fe5e7821bc1d42a514c0b2e906b821a846a61d2e7e3dca';
const prisma = new PrismaClient();

interface Options {
  entriesDirectory?: string;
  wordListsDirectory?: string;
  apply: boolean;
  offline: boolean;
  excludeWordsFile?: string;
  pilotOutput?: string;
  reportOutput?: string;
}

function parseOptions(args: string[]): Options {
  const values = new Map<string, string>();
  let apply = false;
  let offline = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (argument === '--apply') {
      apply = true;
      continue;
    }
    if (argument === '--offline') {
      offline = true;
      continue;
    }
    if (!argument.startsWith('--')) throw new Error(`Unexpected argument: ${argument}`);
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${argument}`);
    values.set(argument, value);
    index += 1;
  }
  const entriesDirectory = values.get('--source-dir');
  const wordListsDirectory = values.get('--wordlists-dir');
  if (Boolean(entriesDirectory) !== Boolean(wordListsDirectory)) {
    throw new Error('Usage: npm run db:vocabulary -- --source-dir <entries> --wordlists-dir <lists> [--pilot-output <path>] [--report-output <path>] [--exclude-words-file <path>] [--offline] [--apply]');
  }
  if (apply && offline) throw new Error('--offline cannot be combined with --apply');
  return {
    entriesDirectory,
    wordListsDirectory,
    apply,
    offline,
    ...(values.has('--exclude-words-file') ? { excludeWordsFile: values.get('--exclude-words-file')! } : {}),
    ...(values.has('--pilot-output') ? { pilotOutput: values.get('--pilot-output')! } : {}),
    ...(values.has('--report-output') ? { reportOutput: values.get('--report-output')! } : {}),
  };
}

function reportText(
  summary: ReturnType<typeof summarizeCatalog>,
  sourceEntryCount: number,
  inputsHash: string,
  databaseCollisionCheck: boolean,
  reservedCount: number,
): string {
  const categoryRows = Object.entries(summary.categoryCounts)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([category, count]) => `| ${category} | ${count} |`)
    .join('\n');
  const topicRows = Object.entries(summary.verifiedTopicMembershipCounts)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([topic, count]) => `| ${topic} | ${count} |`)
    .join('\n');
  return `# VOTOI Vocabulary Import Preview\n\n`
    + `- Dictionary: [${SOURCE_NAME}](${SOURCE_URL})\n`
    + `- Pinned version: \`${SOURCE_VERSION}\`\n`
    + `- Data license: ${SOURCE_LICENSE}\n`
    + `- Source entries inspected: ${sourceEntryCount}\n`
    + `- Selected unique headwords: ${summary.uniqueHeadwords}\n`
    + `- Translation coverage: ${summary.translationCoverage}/${summary.headwords}\n`
    + `- IPA coverage: ${summary.ipaHeadwords}/${summary.headwords} (${summary.ipaCoveragePercent}%)\n`
    + `- Examples: ${summary.exampleHeadwords}/${summary.headwords}; the selected source provides no examples\n`
    + `- Vietnamese sense rows: ${summary.totalSenseRows}\n`
    + `- Headwords with multiple stored senses: ${summary.headwordsWithMultipleSenses}\n`
    + `- Existing public-word collision check: ${databaseCollisionCheck ? `performed (${reservedCount} existing headwords reserved)` : 'not performed (offline preview)'}\n`
    + `- Input SHA-256: \`${inputsHash}\`\n\n`
    + `## Primary category counts\n\n| Category | Headwords |\n| --- | ---: |\n${categoryRows}\n\n`
    + `## Verified list memberships (overlap is expected)\n\n| Topic | Headwords |\n| --- | ---: |\n${topicRows}\n\n`
    + `Business and academic list shortfalls are retained as unclassified rather than inferred.`
    + ` NAWL membership is academic; no IELTS-specific list was used.\n`;
}

async function writePilot(outputPath: string, words: Awaited<ReturnType<typeof loadCatalog>>['words']) {
  await mkdir(path.dirname(outputPath), { recursive: true });
  const pilot = words.slice(0, 100).map((word) => ({
    word: word.word,
    category: word.category,
    topics: word.topics,
    sourceKey: word.sourceKey,
    pronunciationIPA: word.pronunciations,
    senses: word.senses.map((sense) => ({
      partOfSpeech: sense.partOfSpeech,
      translation: sense.translation,
      englishGloss: sense.englishGloss,
      sourceEntryId: sense.sourceEntryId,
      sourceName: SOURCE_NAME,
      sourceUrl: SOURCE_URL,
      sourceVersion: SOURCE_VERSION,
      sourceLicense: SOURCE_LICENSE,
      translationProvider: null,
      translationStatus: 'machine-generated',
      reviewStatus: 'unreviewed',
    })),
  }));
  await writeFile(outputPath, `${JSON.stringify(pilot, null, 2)}\n`, 'utf8');
}

async function importWords(
  words: Awaited<ReturnType<typeof loadCatalog>>['words'],
  fingerprint: string,
  datasetKey: string,
) {
  const target = words.length;
  const sourceFilter = { ownerId: null, languageCode: 'en', sourceKey: { in: words.map((word) => word.sourceKey) } };
  const languageRows = await prisma.language.findMany({
    where: { code: { in: ['en', 'vi'] } },
    select: { code: true },
  });
  if (new Set(languageRows.map(({ code }) => code)).size !== 2) {
    throw new Error('The required en and vi language rows must exist before importing vocabulary');
  }

  const previous = await prisma.vocabularyImportCheckpoint.findUnique({ where: { datasetKey } });
  if (previous && previous.manifestHash !== fingerprint) {
    throw new Error('The checkpoint input hash differs from the current source files; refusing to alter the existing import');
  }
  if (previous?.status === 'completed') {
    const count = await prisma.vocabularyItem.count({
      where: sourceFilter,
    });
    if (count !== target) {
      throw new Error(`Completed checkpoint found ${count} source rows; expected ${target}`);
    }
    console.log(`Import already complete: ${count} public headwords.`);
    return;
  }

  const batches: (typeof words)[] = [];
  for (let index = 0; index < words.length; index += BATCH_SIZE) {
    batches.push(words.slice(index, index + BATCH_SIZE));
  }
  const startBatch = Math.max(0, (previous?.lastCompletedBatch ?? -1) + 1);
  let senseRows = previous?.senseRows ?? 0;

  for (let batchIndex = startBatch; batchIndex < batches.length; batchIndex += 1) {
    const batch = batches[batchIndex]!;
    const processedHeadwords = Math.min((batchIndex + 1) * BATCH_SIZE, words.length);
    const batchSenseRows = batch.reduce((total, word) => total + word.senses.length, 0);
    await prisma.$transaction(async (transaction) => {
      await transaction.vocabularyItem.createMany({
        data: batch.map((word): Prisma.VocabularyItemCreateManyInput => ({
          languageCode: 'en',
          ownerId: null,
          sourceKey: word.sourceKey,
          word: word.word,
          normalizedWord: word.normalizedWord,
          partOfSpeech: word.partOfSpeech,
          meaning: word.meaning,
          meaningLanguageCode: 'vi',
          definition: word.definition,
          category: word.category,
          topics: word.topics,
          topicSources: topicSourcesJson(word.topicSources),
          frequencyRank: word.frequencyRank,
          frequencySourceName: word.frequencySourceName,
          frequencySourceUrl: word.frequencySourceUrl,
        })),
        skipDuplicates: true,
      });

      const itemRows = await transaction.vocabularyItem.findMany({
        where: { ownerId: null, sourceKey: { in: batch.map(({ sourceKey }) => sourceKey) } },
        select: { id: true, sourceKey: true },
      });
      if (itemRows.length !== batch.length) {
        throw new Error('A public vocabulary collision prevented a complete batch; no records in that batch were committed');
      }
      const itemIdBySourceKey = new Map(itemRows.map(({ id, sourceKey }) => [sourceKey!, id]));
      const senseRowsToCreate: Prisma.VocabularySenseCreateManyInput[] = [];
      const pronunciationsToCreate: Prisma.VocabularyPronunciationCreateManyInput[] = [];
      for (const word of batch) {
        const vocabularyItemId = itemIdBySourceKey.get(word.sourceKey);
        if (!vocabularyItemId) throw new Error(`Missing vocabulary row for ${word.sourceKey}`);
        for (const sense of word.senses) {
          senseRowsToCreate.push({
            vocabularyItemId,
            sourceEntryId: sense.sourceEntryId,
            senseIndex: sense.senseIndex,
            partOfSpeech: sense.partOfSpeech,
            translation: sense.translation,
            englishGloss: sense.englishGloss,
            exampleSentence: null,
            exampleTranslation: null,
            sourceName: SOURCE_NAME,
            sourceUrl: SOURCE_URL,
            sourceVersion: SOURCE_VERSION,
            sourceLicense: SOURCE_LICENSE,
            translationProvider: null,
            translationStatus: 'machine-generated',
            reviewStatus: 'unreviewed',
            sourceMetadata: senseSourceMetadata(sense),
          });
        }
        for (const value of word.pronunciations) {
          pronunciationsToCreate.push({ vocabularyItemId, scheme: 'IPA', value });
        }
      }
      if (senseRowsToCreate.length) {
        await transaction.vocabularySense.createMany({ data: senseRowsToCreate, skipDuplicates: true });
      }
      if (pronunciationsToCreate.length) {
        await transaction.vocabularyPronunciation.createMany({ data: pronunciationsToCreate, skipDuplicates: true });
      }

      await transaction.vocabularyImportCheckpoint.upsert({
        where: { datasetKey },
        create: {
          datasetKey,
          sourceVersion: SOURCE_VERSION,
          manifestHash: fingerprint,
          targetCount: target,
          lastCompletedBatch: batchIndex,
          processedHeadwords,
          senseRows: batchSenseRows,
          status: 'in_progress',
        },
        update: {
          lastCompletedBatch: batchIndex,
          processedHeadwords,
          senseRows: { increment: batchSenseRows },
          status: 'in_progress',
        },
      });
    });
    senseRows += batchSenseRows;
    console.log(`Committed batch ${batchIndex + 1}/${batches.length} (${processedHeadwords}/${target} headwords).`);
  }

  const importedCount = await prisma.vocabularyItem.count({
    where: sourceFilter,
  });
  if (importedCount !== target) {
    throw new Error(`Import produced ${importedCount} public headwords; expected ${target}`);
  }
  const actualSenseRows = await prisma.vocabularySense.count({
    where: { vocabularyItem: sourceFilter },
  });
  await prisma.vocabularyImportCheckpoint.update({
    where: { datasetKey },
    data: {
      processedHeadwords: importedCount,
      senseRows: actualSenseRows,
      status: 'completed',
      completedAt: new Date(),
    },
  });
  console.log(JSON.stringify({ importedHeadwords: importedCount, senseRows: actualSenseRows, checkpoint: datasetKey, trackedSenseRows: senseRows }));
}

async function loadInput(options: Options) {
  if (options.entriesDirectory && options.wordListsDirectory) {
    const [catalog, fingerprint] = await Promise.all([
      loadCatalog(options.entriesDirectory, options.wordListsDirectory),
      inputFingerprint(options.entriesDirectory, options.wordListsDirectory),
    ]);
    return { ...catalog, candidateHeadwords: catalog.words.length, fingerprint, release: false };
  }
  const compressed = await readFile(path.resolve('data/english/v1.json.gz'));
  if (createHash('sha256').update(compressed).digest('hex') !== RELEASE_HASH) {
    throw new Error('Bundled English dictionary checksum mismatch');
  }
  const data = JSON.parse(gunzipSync(compressed).toString('utf8')) as {
    fingerprint: string; sourceEntryCount: number; candidateHeadwords: number; words: CatalogWord[];
  };
  return { ...data, release: true };
}

async function main(args: string[]) {
  const options = parseOptions(args);
  const { words, sourceEntryCount, fingerprint, candidateHeadwords, release } = await loadInput(options);
  if (!options.offline && options.excludeWordsFile) {
    throw new Error('--exclude-words-file can only be used with --offline');
  }
  const existingPublicRows = options.offline ? [] : await prisma.vocabularyItem.findMany({
    where: { languageCode: 'en', ownerId: null },
    select: { normalizedWord: true, sourceKey: true },
  });
  const offlineReserved = options.excludeWordsFile
    ? (await readFile(options.excludeWordsFile, 'utf8')).split(/\r?\n/u).map((word) => word.trim().normalize('NFKC').toLowerCase()).filter(Boolean)
    : [];
  const reserved = new Set([
    ...existingPublicRows
    .filter(({ sourceKey }) => !sourceKey?.startsWith(SOURCE_KEY_PREFIX))
    .map(({ normalizedWord }) => normalizedWord),
    ...offlineReserved,
  ]);
  const selected = release ? words.filter((word) => !reserved.has(word.normalizedWord)) : selectCatalogWords(words, reserved);
  const existingKeys = new Set(existingPublicRows.map((row) => row.sourceKey));
  const summary = summarizeCatalog(selected);
  const selectedHash = manifestHash(selected);
  const checkpointHash = createHash('sha256')
    .update(fingerprint)
    .update(selectedHash)
    .digest('hex');
  console.log(JSON.stringify({
    mode: options.apply ? 'import' : 'dry-run',
    sourceEntryCount,
    candidateHeadwords,
    alreadyPresent: selected.filter((word) => existingKeys.has(word.sourceKey)).length,
    pendingInserts: selected.filter((word) => !existingKeys.has(word.sourceKey)).length,
    selectedManifestHash: selectedHash,
    inputFingerprint: fingerprint,
    databaseCollisionCheck: !options.offline,
    reservedExistingPublicHeadwords: reserved.size,
    summary,
  }, null, 2));
  if (options.pilotOutput) await writePilot(options.pilotOutput, selected);
  if (options.reportOutput) {
    await mkdir(path.dirname(options.reportOutput), { recursive: true });
    await writeFile(options.reportOutput, reportText(summary, sourceEntryCount, fingerprint, !options.offline, reserved.size), 'utf8');
  }
  if (options.apply) {
    const edition = release ? 'v1.0.0' : String(selected.length);
    await importWords(selected, checkpointHash, `${SOURCE_NAME}:${SOURCE_VERSION}:en-vi:${edition}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  void main(process.argv.slice(2))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(async () => prisma.$disconnect());
}
