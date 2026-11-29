import { chineseStarter } from './chineseStarter';

export interface VocabularyEntry {
  id: string;
  serverId?: string;
  canEdit?: boolean;
  word: string;
  pronunciation: {
    ipa?: string;
    hiragana?: string;
    katakana?: string;
    kanji?: string;
    romaji?: string;
    simplified?: string;
    traditional?: string;
    pinyin?: string;
    hangul?: string;
    romanization?: string;
  };
  partOfSpeech: string;
  translation: string;
  senses?: VocabularySense[];
  cefrClassifications?: VocabularyCefrClassification[];
  examTags?: VocabularyExamTag[];
  definition: string;
  example: string;
  exampleTranslation: string;
  category: string;
  level: VocabularyLevel | null;
}

export type VocabularyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface VocabularySense {
  partOfSpeech: string;
  translation: string;
  englishGloss?: string;
  cefrClassification?: VocabularySenseCefrClassification;
  domainClassifications?: VocabularyDomainClassification[];
}

export interface VocabularySenseCefrClassification {
  cefrLevel: string | null;
  classificationStatus: 'VERIFIED' | 'ESTIMATED' | 'UNCLASSIFIED';
  confidence: number | null;
  sourceName: string | null;
}

export interface VocabularyCefrClassification {
  partOfSpeech: string;
  cefrLevel: string | null;
  classificationStatus: 'VERIFIED' | 'ESTIMATED' | 'UNCLASSIFIED';
  confidence: number | null;
  sourceName: string | null;
}

export interface VocabularyDomainClassification {
  slug: string;
  name: string;
  parentSlug: string | null;
  parentName: string | null;
  isPrimary: boolean;
  classificationStatus: 'VERIFIED' | 'ESTIMATED' | 'UNCLASSIFIED';
  confidence: number | null;
  sourceName: string;
}

export interface VocabularyExamTag {
  slug: string;
  name: string;
  tagType: 'EXAM' | 'LEARNING';
  sourceNames: string[];
}

export const VOCABULARY_BY_LANGUAGE: Record<string, VocabularyEntry[]> = {
  'zh-CN': chineseStarter,
  en: [
    {
      id: 'eloquent',
      word: 'eloquent',
      pronunciation: { ipa: '/ˈel.ə.kwənt/' },
      partOfSpeech: 'adjective',
      translation: 'hùng hồn, lưu loát',
      definition: 'Fluent or persuasive in speaking or writing, expressing ideas with clarity and grace.',
      example: 'She gave an eloquent presentation that persuaded the entire executive board.',
      exampleTranslation: 'Cô ấy đã trình bày một bài thuyết trình hùng hồn thuyết phục được toàn bộ ban giám đốc.',
      category: 'Communication',
      level: 'Intermediate',
    },
    {
      id: 'negotiate',
      word: 'negotiate',
      pronunciation: { ipa: '/nɪˈɡoʊ.ʃi.eɪt/' },
      partOfSpeech: 'verb',
      translation: 'đàm phán, thương lượng',
      definition: 'To discuss something formally in order to reach an agreement.',
      example: 'The teams negotiated a new delivery schedule.',
      exampleTranslation: 'Hai nhóm đã đàm phán một lịch giao hàng mới.',
      category: 'Business',
      level: 'Intermediate',
    },
    {
      id: 'concession',
      word: 'concession',
      pronunciation: { ipa: '/kənˈseʃ.ən/' },
      partOfSpeech: 'noun',
      translation: 'sự nhượng bộ',
      definition: 'Something that is given up or agreed to in order to reach a settlement.',
      example: 'Both sides made a concession to close the deal.',
      exampleTranslation: 'Cả hai bên đều nhượng bộ để hoàn tất thỏa thuận.',
      category: 'Business',
      level: 'Advanced',
    },
    {
      id: 'persuasive',
      word: 'persuasive',
      pronunciation: { ipa: '/pɚˈsweɪ.sɪv/' },
      partOfSpeech: 'adjective',
      translation: 'có sức thuyết phục',
      definition: 'Good at convincing someone to believe or do something.',
      example: 'Her proposal was clear and persuasive.',
      exampleTranslation: 'Đề xuất của cô ấy rõ ràng và có sức thuyết phục.',
      category: 'Communication',
      level: 'Intermediate',
    },
    {
      id: 'itinerary',
      word: 'itinerary',
      pronunciation: { ipa: '/aɪˈtɪn.ə.rer.i/' },
      partOfSpeech: 'noun',
      translation: 'lịch trình chuyến đi',
      definition: 'A plan or route for a journey, including the places to visit.',
      example: 'We shared the conference itinerary with all attendees.',
      exampleTranslation: 'Chúng tôi đã chia sẻ lịch trình hội nghị với tất cả người tham dự.',
      category: 'Travel',
      level: 'Intermediate',
    },
  ],
};

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  category: 'Vocabulary' | 'Grammar' | 'TOEIC';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
}

export const ENGLISH_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q-negotiate',
    prompt: 'Which word means “to discuss formally in order to reach an agreement”?',
    options: ['Negotiate', 'Itinerary', 'Eloquent', 'Concession'],
    answer: 'Negotiate',
    explanation: 'To negotiate is to discuss terms with the aim of reaching an agreement.',
    category: 'Vocabulary',
    difficulty: 'Intermediate',
  },
  {
    id: 'q-concession',
    prompt: 'A concession is something a person or group agrees to give up during…',
    options: ['a negotiation', 'an itinerary', 'a pronunciation', 'a presentation'],
    answer: 'a negotiation',
    explanation: 'A concession is a compromise made to help reach an agreement.',
    category: 'Vocabulary',
    difficulty: 'Advanced',
  },
  {
    id: 'q-grammar',
    prompt: 'Choose the correct sentence.',
    options: [
      'If I had more time, I would review the notes.',
      'If I have more time, I would reviewed the notes.',
      'If I had more time, I will reviewed the notes.',
      'If I would have more time, I review the notes.',
    ],
    answer: 'If I had more time, I would review the notes.',
    explanation: 'The second conditional uses if + past simple, followed by would + base verb.',
    category: 'Grammar',
    difficulty: 'Intermediate',
  },
  {
    id: 'q-toeic',
    prompt: 'The contract will take effect ___ both parties sign it.',
    options: ['once', 'although', 'despite', 'unless'],
    answer: 'once',
    explanation: '“Once” means as soon as the condition is fulfilled.',
    category: 'TOEIC',
    difficulty: 'Intermediate',
  },
];
