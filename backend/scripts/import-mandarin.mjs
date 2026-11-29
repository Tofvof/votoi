import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const catalog = JSON.parse(await readFile(new URL('../data/mandarin/v1.json', import.meta.url), 'utf8'));
const prisma = new PrismaClient();
const code = 'zh-CN';
const quizId = '04ec3d48-a2c2-4d51-a19b-65846839ea80';
const apply = process.argv.includes('--apply');
if (process.argv.slice(2).some(arg => arg !== '--apply')) throw Error('Expected --apply or no arguments');
if (new Set(catalog.words.map(item => item.word)).size !== catalog.words.length) throw Error('Duplicate Mandarin headword');

async function importRelease(tx) {
  if (apply) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('votoi-mandarin-v1'))`;
  const existing = await tx.vocabularyItem.findMany({
    where: { languageCode: code, ownerId: null }, select: { normalizedWord: true }
  });
  const known = new Set(existing.map(item => item.normalizedWord));
  const additions = catalog.words.filter(item => !known.has(item.word));
  const quizExists = await tx.quiz.findUnique({ where: {id: quizId}, select: {id: true} });
  console.log(JSON.stringify({mode:apply?'apply':'dry-run', catalog:catalog.words.length, existing:existing.length,
    additions:additions.length, skipped:catalog.words.length-additions.length, createQuiz:!quizExists}));
  if (!apply) return;
  for (const item of additions) {
    const examples = item.senses.filter(sense => sense.example);
    await tx.vocabularyItem.create({data:{
      languageCode:code, word:item.word, normalizedWord:item.word, sourceKey:'viwikt:mandarin:'+item.word,
      meaningLanguageCode:'vi', meaning:item.senses[0].translation, partOfSpeech:item.senses[0].pos,
      category:'HSK 2.0 · '+item.hsk,
      pronunciations:{create:[{scheme:'PINYIN',value:item.pinyin}]},
      examples:{create:examples.map(sense=>({sentence:sense.example,translation:sense.exampleTranslation??null,
        translationLanguageCode:sense.exampleTranslation?'vi':null}))},
      senses:{create:item.senses.map((sense,index)=>({sourceEntryId:'viwikt:'+sense.page,senseIndex:index,
        partOfSpeech:sense.pos,translation:sense.translation,sourceName:'Wiktionary tiếng Việt',
        sourceUrl:'https://vi.wiktionary.org/wiki/'+encodeURIComponent(sense.page),
        sourceVersion:catalog.sourceSha256,sourceLicense:'CC BY-SA 4.0',translationStatus:'source',
        reviewStatus:'source community',sourceMetadata:{traditional:item.traditional,hskVersion:'2.0',hsk:item.hsk}}))}
    }});
  }
  if (!quizExists) {
    const starters = ['学习','谢谢','爸爸','游泳'].map(word => catalog.words.find(item=>item.word===word));
    const options = starters.map(item=>item.senses[0].translation);
    await tx.quiz.create({data:{id:quizId,languageCode:code,title:'Từ vựng tiếng Trung cơ bản',
      category:'Vocabulary',difficulty:'Beginner',isPublished:true,
      questions:{create:starters.map((item,index)=>({prompt:`“${item.word}” (${item.pinyin}) có nghĩa là gì?`,
        options,correctOption:index,sortOrder:index}))}}});
  }
}

try {
  await prisma.$transaction(importRelease,{timeout:120000});
} finally {
  await prisma.$disconnect();
}
