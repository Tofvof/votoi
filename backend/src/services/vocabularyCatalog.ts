import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { Prisma } from '@prisma/client';

export const SOURCE_VERSION = '4d6e92e8bcf8e3e762410c2b0a9f98fea8e62e5b';
export const SOURCE_NAME = 'thichhoc-dict';
export const SOURCE_URL = `https://github.com/thichhoc-org/thichhoc-dict/tree/${SOURCE_VERSION}/dict-en-vi`;
export const SOURCE_LICENSE = 'CC BY-SA 4.0';
export const TARGET_HEADWORDS = 10_000;
export const SOURCE_KEY_PREFIX = `${SOURCE_NAME}:${SOURCE_VERSION}:en:`;

export interface DictionaryEntry {
  id: string;
  lang: string;
  headword: string;
  pos: string | null;
  pron: string | null;
  sensesVi: string[];
  sensesEn: string[];
  glossEn: string[];
  source: string | null;
}

export interface TopicSource {
  topic: string;
  sourceName: string;
  sourceUrl: string;
  sourceVersion: string;
  sourceLicense: string;
  rank: number | null;
}

export interface CatalogSense {
  sourceEntryId: string;
  senseIndex: number;
  partOfSpeech: string | null;
  translation: string;
  englishGloss: string | null;
  sourceTags: string | null;
  englishGlosses: string[];
  englishSenseLabels: string[];
}

export interface CatalogWord {
  word: string;
  normalizedWord: string;
  sourceKey: string;
  meaning: string;
  definition: string | null;
  partOfSpeech: string | null;
  category: string;
  topics: string[];
  topicSources: TopicSource[];
  frequencyRank: number | null;
  frequencySourceName: string | null;
  frequencySourceUrl: string | null;
  pronunciations: string[];
  senses: CatalogSense[];
}

interface WordListDefinition {
  fileName: string;
  wordColumn: number;
  rankColumn: number | null;
  hasHeader: boolean;
  sourceName: string;
  sourceUrl: string;
  sourceVersion: string;
  topic: string;
}

const WORD_LISTS: WordListDefinition[] = [
  {
    fileName: 'NGSL_12_stats.csv',
    wordColumn: 0,
    rankColumn: 1,
    hasHeader: true,
    sourceName: 'New General Service List',
    sourceUrl: 'https://www.newgeneralservicelist.com/new-general-service-list',
    sourceVersion: 'NGSL 1.2',
    topic: 'general',
  },
  {
    fileName: 'NGSL-GR_rank.csv',
    wordColumn: 1,
    rankColumn: 0,
    hasHeader: true,
    sourceName: 'New General Service List - Graded Reader',
    sourceUrl: 'https://www.newgeneralservicelist.com/ngsl-graded-reader',
    sourceVersion: 'NGSL-GR 1.0',
    topic: 'general',
  },
  {
    fileName: 'BSL_120_stats.csv',
    wordColumn: 0,
    rankColumn: 1,
    hasHeader: true,
    sourceName: 'Business Service List',
    sourceUrl: 'https://www.newgeneralservicelist.com/business-service-list',
    sourceVersion: 'BSL 1.2',
    topic: 'business',
  },
  {
    fileName: 'TSL_12_stats.csv',
    wordColumn: 0,
    rankColumn: 1,
    hasHeader: true,
    sourceName: 'TOEIC Service List',
    sourceUrl: 'https://www.newgeneralservicelist.com/toeic-service-list',
    sourceVersion: 'TSL 1.2',
    topic: 'toeic',
  },
  {
    fileName: 'NAWL_12_lemmatized_for_research.csv',
    wordColumn: 0,
    rankColumn: null,
    hasHeader: false,
    sourceName: 'New Academic Word List',
    sourceUrl: 'https://www.newgeneralservicelist.com/new-academic-word-list',
    sourceVersion: 'NAWL 1.2',
    topic: 'academic',
  },
];

const LICENSED_LIST_LICENSE = 'CC BY-SA 4.0';
const HEADWORD_PATTERN = /^[\p{L}]+(?:['’\-][\p{L}]+)*$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(record: Record<string, unknown>, key: string, context: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${context}: expected a non-empty string field "${key}"`);
  }
  return value;
}

function optionalString(value: unknown, field: string, context: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new Error(`${context}: expected "${field}" to be a string`);
  return value;
}

function stringArray(value: unknown, field: string, context: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new Error(`${context}: expected "${field}" to be an array of strings`);
  }
  return value;
}

export function parseDictionaryEntry(value: unknown, context: string): DictionaryEntry {
  if (!isRecord(value)) throw new Error(`${context}: expected a JSON object`);
  const entry: DictionaryEntry = {
    id: requiredString(value, 'id', context),
    lang: requiredString(value, 'lang', context),
    headword: requiredString(value, 'headword', context),
    pos: optionalString(value.pos, 'pos', context),
    pron: optionalString(value.pron, 'pron', context),
    sensesVi: stringArray(value.senses_vi, 'senses_vi', context),
    sensesEn: stringArray(value.senses_en, 'senses_en', context),
    glossEn: stringArray(value.gloss_en, 'gloss_en', context),
    source: optionalString(value.source, 'source', context),
  };
  if (entry.lang !== 'en-vi') throw new Error(`${context}: unsupported language pair "${entry.lang}"`);
  return entry;
}

export function normalizeHeadword(word: string): string {
  return word.normalize('NFKC').toLowerCase();
}

export function parseCsvColumns(line: string): string[] {
  const columns: string[] = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]!;
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ',' && !quoted) {
      columns.push(value);
      value = '';
    } else {
      value += character;
    }
  }
  columns.push(value);
  return columns;
}

async function loadTopicSources(directory: string): Promise<Map<string, TopicSource[]>> {
  const sourcesByWord = new Map<string, TopicSource[]>();
  for (const definition of WORD_LISTS) {
    const filePath = path.join(directory, definition.fileName);
    const bytes = await readFile(filePath);
    const contents = new TextDecoder('windows-1252').decode(bytes);
    const lines = contents.split(/\r?\n/u);
    let rows = 0;
    for (const [index, line] of lines.entries()) {
      if (!line.trim() || (definition.hasHeader && index === 0)) continue;
      const columns = parseCsvColumns(line);
      const rawWord = columns[definition.wordColumn]?.trim();
      if (!rawWord) continue;
      const word = normalizeHeadword(rawWord);
      const rawRank = definition.rankColumn === null ? null : columns[definition.rankColumn]?.trim();
      const rank = rawRank && /^\d+$/u.test(rawRank) ? Number(rawRank) : null;
      const membership: TopicSource = {
        topic: definition.topic,
        sourceName: definition.sourceName,
        sourceUrl: definition.sourceUrl,
        sourceVersion: definition.sourceVersion,
        sourceLicense: LICENSED_LIST_LICENSE,
        rank,
      };
      const existing = sourcesByWord.get(word) ?? [];
      const sameSourceIndex = existing.findIndex((source) => source.sourceName === membership.sourceName);
      if (sameSourceIndex < 0) existing.push(membership);
      else if (rank !== null && (existing[sameSourceIndex]!.rank === null || rank < existing[sameSourceIndex]!.rank!)) {
        existing[sameSourceIndex] = membership;
      }
      sourcesByWord.set(word, existing);
      rows += 1;
    }
    if (rows === 0) throw new Error(`No rows were read from ${filePath}`);
  }
  return sourcesByWord;
}

function primaryCategory(topics: Set<string>): string {
  if (topics.has('business') || topics.has('toeic')) return 'Business & TOEIC';
  if (topics.has('academic')) return 'Academic';
  if (topics.has('general')) return 'General & Everyday';
  return 'Unclassified';
}

function rankForCategory(category: string, sources: TopicSource[]): { rank: number | null; name: string | null; url: string | null } {
  const preferred = category === 'Business & TOEIC'
    ? ['Business Service List', 'TOEIC Service List']
    : category === 'General & Everyday'
      ? ['New General Service List', 'New General Service List - Graded Reader']
      : [];
  const source = preferred
    .map((name) => sources.find((candidate) => candidate.sourceName === name))
    .find((candidate) => candidate !== undefined);
  if (!source) return { rank: null, name: null, url: null };
  return { rank: source.rank, name: source.sourceName, url: source.sourceUrl };
}

function sourceMetadataJson(sense: CatalogSense): Prisma.InputJsonObject {
  return {
    sourceEntryId: sense.sourceEntryId,
    sourceTags: sense.sourceTags,
    unalignedEnglishGlosses: sense.englishGlosses,
    sourceEnglishSenseLabels: sense.englishSenseLabels,
  };
}

export function buildCatalogWords(
  entries: DictionaryEntry[],
  sourcesByWord: Map<string, TopicSource[]>,
): CatalogWord[] {
  const groups = new Map<string, DictionaryEntry[]>();
  for (const entry of entries) {
    const normalizedWord = normalizeHeadword(entry.headword);
    if (!HEADWORD_PATTERN.test(normalizedWord)) continue;
    if (!entry.sensesVi.some((translation) => translation.trim().length > 0)) continue;
    const group = groups.get(normalizedWord) ?? [];
    group.push(entry);
    groups.set(normalizedWord, group);
  }

  const words: CatalogWord[] = [];
  for (const [normalizedWord, sourceEntries] of groups) {
    const word = sourceEntries[0]!.headword;
    const topicSources = sourcesByWord.get(normalizedWord) ?? [];
    const topics = [...new Set(topicSources.map(({ topic }) => topic))].sort();
    const category = primaryCategory(new Set(topics));
    const rank = rankForCategory(category, topicSources);
    const pronunciations = [...new Set(sourceEntries
      .map(({ pron }) => pron?.trim())
      .filter((pronunciation): pronunciation is string => Boolean(pronunciation)))];
    const senses: CatalogSense[] = [];

    for (const entry of sourceEntries) {
      const translations = entry.sensesVi;
      const alignedEnglish = entry.sensesEn.length === translations.length ? entry.sensesEn : [];
      translations.forEach((translation, senseIndex) => {
        const cleanedTranslation = translation.trim();
        if (!cleanedTranslation) return;
        senses.push({
          sourceEntryId: entry.id,
          senseIndex,
          partOfSpeech: entry.pos,
          translation: cleanedTranslation,
          englishGloss: alignedEnglish[senseIndex]?.trim() || null,
          sourceTags: entry.source,
          englishGlosses: entry.glossEn,
          englishSenseLabels: entry.sensesEn,
        });
      });
    }
    if (senses.length === 0) continue;

    words.push({
      word,
      normalizedWord,
      sourceKey: `${SOURCE_KEY_PREFIX}${normalizedWord}`,
      meaning: senses[0]!.translation,
      definition: senses[0]!.englishGloss,
      partOfSpeech: sourceEntries[0]!.pos,
      category,
      topics,
      topicSources,
      frequencyRank: rank.rank,
      frequencySourceName: rank.name,
      frequencySourceUrl: rank.url,
      pronunciations,
      senses,
    });
  }
  return words;
}

function categoryOrder(category: string): number {
  if (category === 'Business & TOEIC') return 0;
  if (category === 'Academic') return 1;
  if (category === 'General & Everyday') return 2;
  return 3;
}

function primaryRank(word: CatalogWord): number {
  return word.frequencyRank ?? Number.MAX_SAFE_INTEGER;
}

export function selectCatalogWords(
  words: CatalogWord[],
  reservedNormalizedWords: Set<string>,
  target = TARGET_HEADWORDS,
): CatalogWord[] {
  const candidates = words.filter((word) => !reservedNormalizedWords.has(word.normalizedWord));
  candidates.sort((left, right) =>
    categoryOrder(left.category) - categoryOrder(right.category)
    || primaryRank(left) - primaryRank(right)
    || left.normalizedWord.localeCompare(right.normalizedWord, 'en'),
  );
  const selected = candidates.slice(0, target);
  if (selected.length !== target) {
    throw new Error(`Only ${selected.length} eligible headwords remain; ${target} are required`);
  }
  if (new Set(selected.map(({ normalizedWord }) => normalizedWord)).size !== target) {
    throw new Error('The selected vocabulary manifest contains duplicate normalized headwords');
  }
  return selected;
}

export function summarizeCatalog(words: CatalogWord[]) {
  const categoryCounts: Record<string, number> = {};
  const topicCounts: Record<string, number> = {};
  const headwordsWithMultipleSenses = words.filter(({ senses }) => senses.length > 1).length;
  const ipaHeadwords = words.filter(({ pronunciations }) => pronunciations.length > 0).length;
  const totalSenses = words.reduce((total, { senses }) => total + senses.length, 0);
  for (const word of words) {
    categoryCounts[word.category] = (categoryCounts[word.category] ?? 0) + 1;
    for (const topic of word.topics) topicCounts[topic] = (topicCounts[topic] ?? 0) + 1;
  }
  return {
    headwords: words.length,
    uniqueHeadwords: new Set(words.map(({ normalizedWord }) => normalizedWord)).size,
    translationCoverage: words.filter(({ senses }) => senses.length > 0).length,
    ipaHeadwords,
    ipaCoveragePercent: Number(((ipaHeadwords / words.length) * 100).toFixed(2)),
    exampleHeadwords: 0,
    totalSenseRows: totalSenses,
    headwordsWithMultipleSenses,
    categoryCounts,
    verifiedTopicMembershipCounts: topicCounts,
  };
}

export function manifestHash(words: CatalogWord[]): string {
  const hash = createHash('sha256');
  for (const word of words) {
    hash.update(JSON.stringify(word));
    hash.update('\n');
  }
  return hash.digest('hex');
}

export function senseSourceMetadata(sense: CatalogSense): Prisma.InputJsonObject {
  return sourceMetadataJson(sense);
}

export function topicSourcesJson(sources: TopicSource[]): Prisma.InputJsonArray {
  return sources.map((source): Prisma.InputJsonObject => ({
    topic: source.topic,
    sourceName: source.sourceName,
    sourceUrl: source.sourceUrl,
    sourceVersion: source.sourceVersion,
    sourceLicense: source.sourceLicense,
    rank: source.rank,
  }));
}

export async function loadCatalog(
  entriesDirectory: string,
  wordListsDirectory: string,
): Promise<{ words: CatalogWord[]; sourceEntryCount: number }> {
  const files = (await readdir(entriesDirectory))
    .filter((name) => name.toLowerCase().endsWith('.jsonl'))
    .sort();
  if (files.length === 0) throw new Error(`No JSONL dictionary shards found in ${entriesDirectory}`);
  const entries: DictionaryEntry[] = [];
  for (const fileName of files) {
    const filePath = path.join(entriesDirectory, fileName);
    const contents = await readFile(filePath, 'utf8');
    for (const [index, line] of contents.split(/\r?\n/u).entries()) {
      if (!line.trim()) continue;
      entries.push(parseDictionaryEntry(JSON.parse(line) as unknown, `${fileName}:${index + 1}`));
    }
  }
  const topicSources = await loadTopicSources(wordListsDirectory);
  return { words: buildCatalogWords(entries, topicSources), sourceEntryCount: entries.length };
}

export async function inputFingerprint(entriesDirectory: string, wordListsDirectory: string): Promise<string> {
  const files: string[] = [];
  for (const [directory, suffix] of [[entriesDirectory, '.jsonl'], [wordListsDirectory, '.csv']] as const) {
    for (const name of (await readdir(directory)).filter((file) => file.endsWith(suffix)).sort()) {
      files.push(path.join(directory, name));
    }
  }
  const hash = createHash('sha256');
  for (const filePath of files) {
    hash.update(path.basename(filePath));
    hash.update(await readFile(filePath));
  }
  return hash.digest('hex');
}
