import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import {
  buildCefrClassification,
  buildExamTagAssignments,
  classifySenseDomains,
  parseCefrReferences,
} from '../src/services/vocabularyClassification.js';

const cefrjCsv = [
  'headword,pos,CEFR,CoreInventory 1,CoreInventory 2,Threshold',
  'charge,noun,B1,Shopping,,Shopping',
  '"bank",noun,A1,"Things in the town, shops and shopping",,Services',
  'network,noun,B1,Media,,',
  'march,noun,A1,,,',
  'march,noun,B1,,,',
].join('\n');

const octanoveCsv = [
  'headword,pos,CEFR,notes',
  'charge,noun,C1,',
  'charge,,C1,missing POS',
].join('\n');

describe('vocabulary classification sources', () => {
  const references = parseCefrReferences(cefrjCsv, octanoveCsv);

  it('keeps exact word/POS source labels verified and leaves conflicts unclassified', () => {
    expect(references.missingPosRowCounts).toEqual({ 'CEFR-J Wordlist 1.6': 0, 'Octanove Vocabulary Profile C1/C2 1.0': 1 });
    expect(buildCefrClassification('charge', 'n', references)).toMatchObject({
      partOfSpeech: 'noun',
      cefrLevel: null,
      classificationStatus: 'UNCLASSIFIED',
      confidence: null,
    });
    expect(buildCefrClassification('bank', 'noun', references)).toMatchObject({
      cefrLevel: 'A1',
      classificationStatus: 'VERIFIED',
      confidence: null,
    });
    expect(buildCefrClassification('march', 'noun', references)).toMatchObject({
      cefrLevel: null,
      classificationStatus: 'UNCLASSIFIED',
    });
    expect(buildCefrClassification('unknown', 'noun', references)).toMatchObject({
      cefrLevel: null,
      classificationStatus: 'UNCLASSIFIED',
    });
  });

  it('classifies sense domains only from aligned English glosses and specific evidence', () => {
    const bank = classifySenseDomains({
      id: 'bank-financial',
      partOfSpeech: 'n',
      translation: 'ngân hàng',
      englishGloss: 'financial institution',
    }, 'bank', references);
    const riverBank = classifySenseDomains({
      id: 'bank-river',
      partOfSpeech: 'n',
      translation: 'bờ sông',
      englishGloss: 'sloping land beside a body of water',
    }, 'bank', references);
    const charge = classifySenseDomains({
      id: 'charge-legal',
      partOfSpeech: 'n',
      translation: 'lời buộc tội',
      englishGloss: 'criminal accusation',
    }, 'charge', references);
    const chargeFee = classifySenseDomains({
      id: 'charge-fee',
      partOfSpeech: 'n',
      translation: 'phí dịch vụ',
      englishGloss: 'price asked for a service',
    }, 'charge', references);
    const server = classifySenseDomains({
      id: 'server-ambiguous',
      partOfSpeech: 'n',
      translation: 'máy chủ',
      englishGloss: null,
    }, 'server', references);
    const network = classifySenseDomains({
      id: 'network-broadcast',
      partOfSpeech: 'n',
      translation: 'mạng phát thanh',
      englishGloss: 'broadcasting system of linked stations',
    }, 'network', references);

    expect(bank.map(({ domainSlug }) => domainSlug)).toContain('banking');
    expect(riverBank).toEqual([]);
    expect(charge.map(({ domainSlug }) => domainSlug)).toContain('legal');
    expect(chargeFee.map(({ domainSlug }) => domainSlug)).toEqual(['finance-accounting']);
    expect(server.map(({ domainSlug }) => domainSlug)).toEqual(['networking']);
    expect(server[0]?.evidence.field).toBe('translation');
    expect(network.map(({ domainSlug }) => domainSlug)).toContain('communication');
    expect(bank.every(({ classificationStatus }) => classificationStatus === 'ESTIMATED')).toBe(true);
    expect(bank[0]?.evidence.confidenceMeaning).toBe('heuristic rule specificity score, not a calibrated probability');
  });

  it('records source-list memberships without claiming official exam endorsement', () => {
    const topicSources: Prisma.JsonArray = [
      {
        topic: 'toeic',
        sourceName: 'TOEIC Service List',
        sourceUrl: 'https://example.test/tsl',
        sourceVersion: 'TSL 1.2',
        sourceLicense: 'CC BY-SA 4.0',
        rank: 12,
      },
      {
        topic: 'workplace',
        sourceName: 'TOEIC Service List',
        sourceUrl: 'https://example.test/tsl',
        sourceVersion: 'TSL 1.2',
        sourceLicense: 'CC BY-SA 4.0',
        rank: 18,
      },
      {
        topic: 'academic',
        sourceName: 'New Academic Word List',
        sourceUrl: 'https://example.test/nawl',
        sourceVersion: 'NAWL 1.2',
        sourceLicense: 'CC BY-SA 4.0',
        rank: null,
      },
    ];
    const assignments = buildExamTagAssignments({
      id: 'word-id',
      word: 'charge',
      partOfSpeech: 'noun',
      topicSources,
      senses: [],
    });

    expect(assignments.map(({ tagId }) => tagId)).toEqual(['toeic', 'academic-english']);
    expect(assignments[0]?.evidence.sourceMemberships).toEqual([
      { topic: 'toeic', rank: 12 },
      { topic: 'workplace', rank: 18 },
    ]);
    expect(assignments[0]?.classificationStatus).toBe('VERIFIED');
    expect(assignments[0]?.evidence.caveat).toContain('not an official ETS vocabulary endorsement');
    expect(assignments[1]?.evidence.caveat).toContain('does not establish IELTS or TOEFL relevance');
  });
});
