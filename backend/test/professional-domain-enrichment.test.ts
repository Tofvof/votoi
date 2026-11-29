import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import {
  buildProfessionalDomainRowsForItem,
  parseOnetDomainReferences,
} from '../src/services/professionalDomainEnrichment.js';
import type { ClassificationItemInput } from '../src/services/vocabularyClassification.js';

const softwareCsv = [
  'O*NET-SOC Code,Title,Workplace Example,Element ID,Element Name,Hot Technology,In Demand',
  '15-1252.00,Software Developers,Database software,2.E.6.f,Data base user interface and query software,N,N',
  '15-1252.00,Software Developers,Microsoft Windows Server,2.E.13.c,Operating system software,Y,N',
  '15-1252.00,Software Developers,File server software,2.E.12.a,File server software,N,N',
  '15-1252.00,Software Developers,Presentation software,2.E.4.f,Presentation software,N,N',
  '15-1252.00,Software Developers,Oracle Advanced Procurement,2.E.2.b,Procurement software,N,N',
  '15-1252.00,Software Developers,Microsoft SQL Server,2.E.6.d,Data base management system software,Y,N',
].join('\n');

const knowledgeCsv = [
  'O*NET-SOC Code,Title,Element ID,Element Name,Scale ID,Scale Name,Data Value,N,Standard Error,Lower CI Bound,Upper CI Bound,Recommend Suppress,Not Relevant,Date,Domain Source',
  '15-1252.00,Software Developers,2.C.1.c,Economics and Accounting,IM,Importance,2.1,20,0.1,1.9,2.3,N,,08/2023,Incumbent',
  '15-1252.00,Software Developers,2.C.1.a,Administration and Management,IM,Importance,2.1,20,0.1,1.9,2.3,N,,08/2023,Incumbent',
  '15-1252.00,Software Developers,2.C.1.f,Personnel and Human Resources,IM,Importance,2.1,20,0.1,1.9,2.3,N,,08/2023,Incumbent',
  '15-1252.00,Software Developers,2.C.10,Transportation,IM,Importance,2.1,20,0.1,1.9,2.3,N,,08/2023,Incumbent',
].join('\n');

function item(word: string, translation: string, englishGloss: string | null): ClassificationItemInput {
  return {
    id: `${word}-item`,
    word,
    partOfSpeech: 'noun',
    topicSources: null as Prisma.JsonValue,
    senses: [{
      id: `${word}-sense`,
      partOfSpeech: 'noun',
      translation,
      englishGloss,
    }],
  };
}

describe('professional-domain enrichment', () => {
  const references = parseOnetDomainReferences(softwareCsv, knowledgeCsv);

  it('parses the pinned O*NET file shapes and records occupational term support', () => {
    expect(references.softwareRows).toBe(6);
    expect(references.knowledgeRows).toBe(4);
    expect(references.softwareElementsByHeadwordToken.get('server')).toContain('Operating system software');
  });

  it('adds sense-level estimated labels only when source context and sense evidence align', () => {
    expect(buildProfessionalDomainRowsForItem(item('database', 'cơ sở dữ liệu; CSDL', null), references))
      .toMatchObject([{ domainSlug: 'databases', classificationStatus: 'ESTIMATED', isPrimary: false }]);
    expect(buildProfessionalDomainRowsForItem(item('presentation', 'thuyết trình', null), references))
      .toMatchObject([{ domainSlug: 'meetings', classificationStatus: 'ESTIMATED' }]);
    expect(buildProfessionalDomainRowsForItem(item('procurement', 'sự thu mua', 'act of getting possession of something'), references))
      .toMatchObject([{ domainSlug: 'business-procurement', classificationStatus: 'ESTIMATED' }]);
    expect(buildProfessionalDomainRowsForItem(item('server', 'máy chủ', null), references))
      .toMatchObject([{ domainSlug: 'systems-administration', classificationStatus: 'ESTIMATED' }]);
    expect(buildProfessionalDomainRowsForItem(item('leadership', 'khả năng lãnh đạo', null), references))
      .toMatchObject([{ domainSlug: 'management', classificationStatus: 'ESTIMATED' }]);
    expect(buildProfessionalDomainRowsForItem(item('leader', 'lãnh đạo', 'person who rules or inspires others'), references)).toEqual([]);
    expect(buildProfessionalDomainRowsForItem(item('lecture', 'thuyết trình', 'deliver a lecture or talk'), references)).toEqual([]);
    expect(buildProfessionalDomainRowsForItem(item('port', 'cảng', null), references))
      .toMatchObject([{ domainSlug: 'transportation', classificationStatus: 'ESTIMATED' }]);
    expect(buildProfessionalDomainRowsForItem(item('aarhus', 'thành phố cảng', 'port city of Denmark'), references)).toEqual([]);
    expect(buildProfessionalDomainRowsForItem(item('payment', 'sự thanh toán', 'act of paying money'), references))
      .toMatchObject([{ domainSlug: 'business-finance-accounting', classificationStatus: 'ESTIMATED' }]);
    expect(buildProfessionalDomainRowsForItem(item('abate', 'hủy bỏ; thanh toán; thủ tiêu', null), references)).toEqual([]);
    expect(buildProfessionalDomainRowsForItem(item('cloud', 'mây', null), references)).toEqual([]);
    expect(buildProfessionalDomainRowsForItem(item('network', 'mạng lưới', 'interconnected system of things or people'), references)).toEqual([]);
  });

  it('does not classify a business homograph from unrelated sense evidence', () => {
    const senses: ClassificationItemInput['senses'] = [
      { id: 'accounting-finance', partOfSpeech: 'noun', translation: 'ngành kế toán', englishGloss: 'occupation of financial record-keeping' },
      { id: 'accounting-explanation', partOfSpeech: 'noun', translation: 'lời giải thích thuyết phục', englishGloss: 'convincing explanation of causes' },
    ];
    const rows = buildProfessionalDomainRowsForItem({
      id: 'accounting-item',
      word: 'accounting',
      partOfSpeech: 'noun',
      topicSources: null as Prisma.JsonValue,
      senses,
    }, references);
    expect(rows.map(({ vocabularySenseId, domainSlug }) => [vocabularySenseId, domainSlug])).toEqual([
      ['accounting-finance', 'business-finance-accounting'],
    ]);
  });
});
