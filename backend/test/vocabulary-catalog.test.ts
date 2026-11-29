import { describe, expect, it } from 'vitest';
import {
  buildCatalogWords,
  senseSourceMetadata,
  selectCatalogWords,
  type DictionaryEntry,
  type TopicSource,
} from '../src/services/vocabularyCatalog.js';

function entry(overrides: Partial<DictionaryEntry> & Pick<DictionaryEntry, 'id' | 'headword'>): DictionaryEntry {
  return {
    lang: 'en-vi',
    pos: 'n',
    pron: null,
    sensesVi: ['nghĩa'],
    sensesEn: [],
    glossEn: [],
    source: 'wiktionary',
    ...overrides,
  };
}

function source(topic: string, sourceName: string, rank: number | null = 1): TopicSource {
  return {
    topic,
    sourceName,
    sourceUrl: 'https://example.test/list',
    sourceVersion: 'test',
    sourceLicense: 'CC BY-SA 4.0',
    rank,
  };
}

describe('vocabulary catalog processing', () => {
  it('preserves all Vietnamese senses without assuming unaligned glosses match', () => {
    const words = buildCatalogWords([
      entry({
        id: 'en:bank:n',
        headword: 'Bank',
        pos: 'n',
        pron: '/bæŋk/',
        sensesVi: ['ngân hàng', 'bờ sông'],
        sensesEn: ['financial institution'],
        glossEn: ['a financial institution', 'land beside a river'],
      }),
      entry({
        id: 'en:bank:v',
        headword: 'bank',
        pos: 'v',
        sensesVi: ['dựa vào'],
        sensesEn: ['rely on'],
      }),
    ], new Map([['bank', [source('general', 'New General Service List')]]]));

    expect(words).toHaveLength(1);
    expect(words[0]).toMatchObject({
      word: 'Bank',
      normalizedWord: 'bank',
      category: 'General & Everyday',
      pronunciations: ['/bæŋk/'],
    });
    expect(words[0]!.senses).toEqual([
      expect.objectContaining({ sourceEntryId: 'en:bank:n', senseIndex: 0, translation: 'ngân hàng', englishGloss: null }),
      expect.objectContaining({ sourceEntryId: 'en:bank:n', senseIndex: 1, translation: 'bờ sông', englishGloss: null }),
      expect.objectContaining({ sourceEntryId: 'en:bank:v', senseIndex: 0, translation: 'dựa vào', englishGloss: 'rely on' }),
    ]);
    expect(senseSourceMetadata(words[0]!.senses[1]!)).toMatchObject({
      unalignedEnglishGlosses: ['a financial institution', 'land beside a river'],
    });
  });

  it('keeps unsupported categories unclassified and excludes reserved public words', () => {
    const entries = [
      entry({ id: 'en:alpha:n', headword: 'alpha' }),
      entry({ id: 'en:beta:n', headword: 'beta' }),
      entry({ id: 'en:gamma:n', headword: 'gamma' }),
      entry({ id: 'en:delta:n', headword: 'delta' }),
    ];
    const categories = new Map<string, TopicSource[]>([
      ['alpha', [source('general', 'New General Service List')]],
      ['beta', [source('business', 'Business Service List')]],
      ['gamma', [source('academic', 'New Academic Word List')]],
    ]);
    const words = buildCatalogWords(entries, categories);

    expect(words.find(({ word }) => word === 'delta')?.category).toBe('Unclassified');
    const selected = selectCatalogWords(words, new Set(['alpha']), 3);
    expect(selected.map(({ category }) => category)).toEqual([
      'Business & TOEIC',
      'Academic',
      'Unclassified',
    ]);
    expect(new Set(selected.map(({ normalizedWord }) => normalizedWord)).size).toBe(3);
    expect(() => selectCatalogWords(words, new Set(), 5)).toThrow('Only 4 eligible headwords remain');
  });
});
