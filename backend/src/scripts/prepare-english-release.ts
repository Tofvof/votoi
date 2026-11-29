import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { inputFingerprint, loadCatalog, manifestHash, selectCatalogWords } from '../services/vocabularyCatalog.js';
import { parseCefrReferences } from '../services/vocabularyClassification.js';

const [entries, lists] = process.argv.slice(2);
if (!entries || !lists) throw new Error('Supply the pinned dictionary entries directory and official word-list directory.');
const fingerprint = await inputFingerprint(entries, lists);
if (fingerprint !== '03bcc3990bb3e72434aa8723fbe1fe081bab8936e765898dcb21ccce288d17ac') {
  throw new Error('Source dictionary or classification word-list bytes differ from the approved snapshot.');
}
const { words, sourceEntryCount } = await loadCatalog(entries, lists);
const reserved = new Set(['eloquent', 'negotiate', 'concession', 'persuasive', 'itinerary']);
const baseline = selectCatalogWords(words, reserved, 10_000);
if (manifestHash(baseline) !== '6f2ab52a97925413e5f8c75e5a24c8088ba637d31d8245a3440a319ce4d60f1d') {
  throw new Error('Original catalog differs from its approved manifest.');
}
for (const word of baseline) reserved.add(word.normalizedWord);
const references = parseCefrReferences(
  await readFile('data/classification/cefrj-v1.6.csv', 'utf8'),
  await readFile('data/classification/octanove-vocabulary-profile-c1c2-1.0.csv', 'utf8'),
);
const curriculum = new Set([...references.labelsByWordPos.values()].flat().map((label) => label.headword.toLowerCase()));
const bilingual = words.filter((word) => !reserved.has(word.normalizedWord)
  && word.partOfSpeech && word.word === word.normalizedWord
  && word.pronunciations.length > 0
  && word.senses.every((sense) => sense.translation.toLowerCase() !== word.normalizedWord)
  && word.senses.some((sense) => sense.englishGloss && /[À-ỹđ]/iu.test(sense.translation)));
bilingual.sort((a, b) =>
  Number(curriculum.has(b.normalizedWord)) - Number(curriculum.has(a.normalizedWord))
  || Number(b.senses.length > 1) - Number(a.senses.length > 1)
  || a.word.length - b.word.length
  || a.normalizedWord.localeCompare(b.normalizedWord, 'en'));
const selected = [...baseline, ...bilingual.slice(0, 9_995)];
const catalog = { fingerprint, sourceEntryCount, candidateHeadwords: words.length, words: selected };
const bytes = gzipSync(JSON.stringify(catalog), { level: 9 });
const destination = 'data/english/v1.json.gz';
await mkdir(path.dirname(destination), { recursive: true });
await writeFile(destination, bytes);
console.log({ selected: selected.length, eligibleAdditions: bilingual.length, sha256: createHash('sha256').update(bytes).digest('hex') });
