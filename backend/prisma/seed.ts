import { PrismaClient, PronunciationScheme, QuizDifficulty, SkillLevel } from '@prisma/client';

const prisma = new PrismaClient();

const languageRows = [
  { code: 'en', name: 'English', nativeName: 'English', isSupported: true, contentAvailable: true },
  { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文', isSupported: true, contentAvailable: true },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', isSupported: false, contentAvailable: false },
];

const vocabulary = [
  { id: '00000000-0000-4000-8000-000000000101', word: 'eloquent', ipa: '/ˈel.ə.kwənt/', pos: 'adjective', meaning: 'hùng hồn, lưu loát', definition: 'Fluent or persuasive in speaking or writing, expressing ideas with clarity and grace.', category: 'Communication', level: SkillLevel.Intermediate, sentence: 'She gave an eloquent presentation that persuaded the entire executive board.', translation: 'Cô ấy đã trình bày một bài thuyết trình hùng hồn thuyết phục được toàn bộ ban giám đốc.' },
  { id: '00000000-0000-4000-8000-000000000102', word: 'negotiate', ipa: '/nɪˈɡoʊ.ʃi.eɪt/', pos: 'verb', meaning: 'đàm phán, thương lượng', definition: 'To discuss something formally in order to reach an agreement.', category: 'Business', level: SkillLevel.Intermediate, sentence: 'The teams negotiated a new delivery schedule.', translation: 'Hai nhóm đã đàm phán một lịch giao hàng mới.' },
  { id: '00000000-0000-4000-8000-000000000103', word: 'concession', ipa: '/kənˈseʃ.ən/', pos: 'noun', meaning: 'sự nhượng bộ', definition: 'Something that is given up or agreed to in order to reach a settlement.', category: 'Business', level: SkillLevel.Advanced, sentence: 'Both sides made a concession to close the deal.', translation: 'Cả hai bên đều nhượng bộ để hoàn tất thỏa thuận.' },
  { id: '00000000-0000-4000-8000-000000000104', word: 'persuasive', ipa: '/pɚˈsweɪ.sɪv/', pos: 'adjective', meaning: 'có sức thuyết phục', definition: 'Good at convincing someone to believe or do something.', category: 'Communication', level: SkillLevel.Intermediate, sentence: 'Her proposal was clear and persuasive.', translation: 'Đề xuất của cô ấy rõ ràng và có sức thuyết phục.' },
  { id: '00000000-0000-4000-8000-000000000105', word: 'itinerary', ipa: '/aɪˈtɪn.ə.rer.i/', pos: 'noun', meaning: 'lịch trình chuyến đi', definition: 'A plan or route for a journey, including the places to visit.', category: 'Travel', level: SkillLevel.Intermediate, sentence: 'We shared the conference itinerary with all attendees.', translation: 'Chúng tôi đã chia sẻ lịch trình hội nghị với tất cả người tham dự.' },
];

const quizRows = [
  { id: '00000000-0000-4000-8000-000000000201', title: 'Business Vocabulary', category: 'Vocabulary', difficulty: QuizDifficulty.Intermediate, questions: [
    { id: '00000000-0000-4000-8000-000000000211', prompt: 'Which word means “to discuss formally in order to reach an agreement”?', options: ['Negotiate', 'Itinerary', 'Eloquent', 'Concession'], correctOption: 0, explanation: 'To negotiate is to discuss terms with the aim of reaching an agreement.' },
    { id: '00000000-0000-4000-8000-000000000212', prompt: 'A concession is something a person or group agrees to give up during…', options: ['a negotiation', 'an itinerary', 'a pronunciation', 'a presentation'], correctOption: 0, explanation: 'A concession is a compromise made to help reach an agreement.' },
  ] },
  { id: '00000000-0000-4000-8000-000000000202', title: 'English Grammar: Conditionals', category: 'Grammar', difficulty: QuizDifficulty.Intermediate, questions: [
    { id: '00000000-0000-4000-8000-000000000213', prompt: 'Choose the correct sentence.', options: ['If I had more time, I would review the notes.', 'If I have more time, I would reviewed the notes.', 'If I had more time, I will reviewed the notes.', 'If I would have more time, I review the notes.'], correctOption: 0, explanation: 'The second conditional uses if + past simple, followed by would + base verb.' },
  ] },
  { id: '00000000-0000-4000-8000-000000000203', title: 'TOEIC Reading Practice', category: 'TOEIC', difficulty: QuizDifficulty.Intermediate, questions: [
    { id: '00000000-0000-4000-8000-000000000214', prompt: 'The contract will take effect ___ both parties sign it.', options: ['once', 'although', 'despite', 'unless'], correctOption: 0, explanation: '“Once” means as soon as the condition is fulfilled.' },
  ] },
];

async function main() {
  for (const language of languageRows) {
    await prisma.language.upsert({ where: { code: language.code }, create: language, update: language });
  }

  for (const word of vocabulary) {
    await prisma.vocabularyItem.upsert({
      where: { id: word.id },
      create: {
        id: word.id,
        languageCode: 'en',
        word: word.word,
        normalizedWord: word.word.toLocaleLowerCase('en'),
        partOfSpeech: word.pos,
        meaning: word.meaning,
        meaningLanguageCode: 'vi',
        definition: word.definition,
        category: word.category,
        level: word.level,
        pronunciations: { create: [{ scheme: PronunciationScheme.IPA, value: word.ipa }] },
        examples: { create: [{ sentence: word.sentence, translation: word.translation, translationLanguageCode: 'vi' }] },
      },
      update: {
        word: word.word,
        meaning: word.meaning,
        definition: word.definition,
        category: word.category,
        level: word.level,
      },
    });
  }

  for (const quiz of quizRows) {
    await prisma.quiz.upsert({
      where: { id: quiz.id },
      create: {
        id: quiz.id,
        languageCode: 'en',
        title: quiz.title,
        category: quiz.category,
        difficulty: quiz.difficulty,
        isPublished: true,
        questions: { create: quiz.questions.map((question, index) => ({ ...question, sortOrder: index })) },
      },
      update: {
        title: quiz.title,
        category: quiz.category,
        difficulty: quiz.difficulty,
        isPublished: true,
      },
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error('Database seed failed', error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
