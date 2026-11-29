import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LearningStoreProvider } from '../data/LearningStore';
import { apiRequest } from '../api/client';
import VocabularyPage from './VocabularyPage';

const { mockedUser } = vi.hoisted(() => ({ mockedUser: { id: 'user-1', email: 'learner@example.test' } }));

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ status: 'authenticated', user: mockedUser }),
}));

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return { ...actual, apiRequest: vi.fn() };
});

const vocabularyId = '00000000-0000-4000-8000-000000000123';
let savedWords: ApiVocabularyItem[];

describe('authenticated vocabulary management', () => {
  beforeEach(() => {
    window.localStorage.clear();
    savedWords = [{
      id: vocabularyId,
      canEdit: true,
      word: '木漏れ日',
      meaning: 'nắng xuyên qua kẽ lá',
      meaningLanguageCode: 'vi',
      definition: 'Ánh nắng lọt qua tán cây.',
      partOfSpeech: 'noun',
      category: 'Nature',
      level: 'Beginner',
      pronunciations: [{ scheme: 'HIRAGANA', value: 'こもれび' }],
      examples: [{ sentence: '木漏れ日がきれいです。', translation: 'Nắng xuyên qua kẽ lá thật đẹp.' }],
    }];

    vi.mocked(apiRequest).mockImplementation(async (path, options = {}) => {
      if (path === '/users/me') {
        return {
          user: {
            id: 'user-1',
            email: 'learner@example.test',
            createdAt: '2026-01-01T00:00:00.000Z',
            profile: { fullName: 'Learner', username: null, avatarUrl: null },
            preferences: { nativeLanguageCode: 'vi', activeLanguageCode: 'en', dailyGoalWords: 20, dailyGoalMinutes: 20 },
            notificationPreferences: {},
            legacyImport: null,
            languages: [{ languageCode: 'en', level: 'Beginner' }],
          },
        } as never;
      }
      if (path === '/languages/mine') return { languages: [{ languageCode: 'en', level: 'Beginner' }] } as never;
      if (path.startsWith('/languages/en/sessions')) return { sessions: [] } as never;
      if (path.startsWith('/languages/en/quiz-attempts')) return { attempts: [] } as never;
      if (path.startsWith('/vocabulary?')) {
        const params = new URLSearchParams(path.split('?')[1]);
        const search = params.get('search')?.toLocaleLowerCase('en') ?? '';
        const searchableText = (word: ApiVocabularyItem) =>
          `${word.word} ${word.meaning} ${word.senses?.map((sense) => sense.translation).join(' ') ?? ''}`.toLocaleLowerCase('en');
        const matchingWords = savedWords.filter((word) => searchableText(word).includes(search));
        const page = Number(params.get('page') ?? '1');
        const limit = Number(params.get('limit') ?? '100');
        return {
          items: matchingWords.slice((page - 1) * limit, page * limit),
          total: matchingWords.length,
          categories: [...new Set(savedWords.map((word) => word.category).filter((value): value is string => Boolean(value)))],
          domains: [
            { id: 'finance-accounting', slug: 'finance-accounting', name: 'Finance & Accounting', parentSlug: null },
            { id: 'finance-banking', slug: 'banking', name: 'Banking', parentSlug: 'finance-accounting' },
          ],
          examTags: [
            { id: 'toeic', slug: 'toeic', name: 'TOEIC', tagType: 'EXAM', description: 'List membership only.' },
          ],
        } as never;
      }
      if (path === `/vocabulary/${vocabularyId}` && options.method === 'PATCH') {
        const changes = JSON.parse(String(options.body)) as Partial<ApiVocabularyItem>;
        savedWords = savedWords.map((word) => ({ ...word, ...changes }));
        return { item: savedWords[0] } as never;
      }
      if (path === `/vocabulary/${vocabularyId}` && options.method === 'DELETE') {
        savedWords = [];
        return undefined as never;
      }
      throw new Error(`Unexpected API request: ${options.method ?? 'GET'} ${path}`);
    });
  });

  it('edits and deletes an owned word only after explicit confirmation', async () => {
    render(
      <MemoryRouter>
        <LearningStoreProvider>
          <VocabularyPage />
        </LearningStoreProvider>
      </MemoryRouter>,
    );

    fireEvent.click((await screen.findByText('木漏れ日')).closest('button')!);
    fireEvent.click(screen.getByRole('button', { name: 'Edit 木漏れ日' }));
    fireEvent.change(screen.getByLabelText('Nghĩa tiếng Việt'), { target: { value: 'sunlight through leaves' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findAllByText('sunlight through leaves')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Delete 木漏れ日' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(savedWords).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa từ' }));

    await waitFor(() => expect(savedWords).toHaveLength(0));
    expect(screen.queryByText('木漏れ日')).not.toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith(`/vocabulary/${vocabularyId}`, expect.objectContaining({ method: 'DELETE' }));
  });

  it('paginates through the complete vocabulary library', async () => {
    savedWords = Array.from({ length: 101 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      canEdit: true,
      word: `word-${index}`,
      meaning: `meaning-${index}`,
      meaningLanguageCode: 'vi',
      definition: null,
      partOfSpeech: null,
      category: 'Test',
      level: 'Beginner' as const,
      pronunciations: [],
      examples: [],
    }));

    render(
      <MemoryRouter>
        <LearningStoreProvider>
          <VocabularyPage />
        </LearningStoreProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('word-0')).toBeInTheDocument();
    expect(screen.getByText('Hiển thị 1–100 trong 101')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sau' }));
    expect(await screen.findByText('word-100')).toBeInTheDocument();
    expect(screen.getByText('Hiển thị 101–101 trong 101')).toBeInTheDocument();
  });

  it('searches and displays additional translated senses', async () => {
    savedWords = [{
      id: vocabularyId,
      canEdit: false,
      word: 'bank',
      meaning: 'ngân hàng',
      meaningLanguageCode: 'vi',
      definition: null,
      partOfSpeech: 'noun',
      category: 'General & Everyday',
      level: null,
      pronunciations: [],
      examples: [],
      senses: [
        { partOfSpeech: 'n', translation: 'ngân hàng', englishGloss: 'financial institution' },
        { partOfSpeech: 'n', translation: 'bờ sông', englishGloss: 'land alongside a river' },
      ],
    }];

    render(
      <MemoryRouter>
        <LearningStoreProvider>
          <VocabularyPage />
        </LearningStoreProvider>
      </MemoryRouter>,
    );

    const search = await screen.findByRole('searchbox', { name: 'Search vocabulary' });
    fireEvent.change(search, { target: { value: 'bờ sông' } });
    fireEvent.click((await screen.findByText('bank')).closest('button')!);
    expect(await screen.findByText('bờ sông')).toBeInTheDocument();
    expect(screen.getByText('land alongside a river')).toBeInTheDocument();
  });

  it('does not infer a difficulty level for imported vocabulary', async () => {
    savedWords = [{
      id: vocabularyId,
      canEdit: false,
      word: 'portfolio',
      meaning: 'hồ sơ năng lực',
      meaningLanguageCode: 'vi',
      definition: null,
      partOfSpeech: 'noun',
      category: 'Business & TOEIC',
      level: null,
      pronunciations: [],
      examples: [],
    }];

    render(
      <MemoryRouter>
        <LearningStoreProvider>
          <VocabularyPage />
        </LearningStoreProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('portfolio')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter by difficulty'), { target: { value: 'Beginner' } });
    await waitFor(() => expect(screen.queryByText('portfolio')).not.toBeInTheDocument());
  });

  it('filters independently by CEFR, domain, subdomain, and list tag', async () => {
    savedWords = [{
      id: vocabularyId,
      canEdit: false,
      word: 'bank',
      meaning: 'ngân hàng',
      meaningLanguageCode: 'vi',
      definition: null,
      partOfSpeech: 'noun',
      category: 'General & Everyday',
      level: null,
      pronunciations: [],
      examples: [],
      cefrClassifications: [{
        partOfSpeech: 'noun',
        cefrLevel: 'B1',
        classificationStatus: 'VERIFIED',
        confidence: null,
        sourceName: 'CEFR-J Wordlist',
      }],
      examTagAssignments: [{
        sourceName: 'TOEIC Service List',
        tag: { slug: 'toeic', name: 'TOEIC', tagType: 'EXAM' },
      }],
      senses: [{
        partOfSpeech: 'n',
        translation: 'ngân hàng',
        englishGloss: 'financial institution',
        cefrClassification: {
          cefrLevel: 'A2',
          classificationStatus: 'VERIFIED',
          confidence: null,
          sourceName: 'Sense-level reference',
        },
        domainClassifications: [{
          isPrimary: true,
          classificationStatus: 'ESTIMATED',
          confidence: 0.85,
          sourceName: 'Local lexical rules',
          domain: {
            slug: 'banking',
            name: 'Banking',
            parent: { slug: 'finance-accounting', name: 'Finance & Accounting' },
          },
        }],
      }],
    }];

    render(
      <MemoryRouter>
        <LearningStoreProvider>
          <VocabularyPage />
        </LearningStoreProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('bank')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter by CEFR level'), { target: { value: 'B1' } });
    fireEvent.change(screen.getByLabelText('Filter by professional domain'), { target: { value: 'finance-accounting' } });
    fireEvent.change(screen.getByLabelText('Filter by professional subdomain'), { target: { value: 'banking' } });
    fireEvent.change(screen.getByLabelText('Filter by exam or learning tag'), { target: { value: 'toeic' } });

    await waitFor(() => {
      const calls = vi.mocked(apiRequest).mock.calls.filter(([path]) => path.startsWith('/vocabulary?'));
      const lastCall = calls[calls.length - 1];
      const params = new URLSearchParams(lastCall?.[0].split('?')[1] ?? '');
      expect(params.get('cefrLevel')).toBe('B1');
      expect(params.get('domain')).toBe('finance-accounting');
      expect(params.get('subdomain')).toBe('banking');
      expect(params.get('examTag')).toBe('toeic');
    });

    fireEvent.click(screen.getByText('bank').closest('button')!);
    expect(await screen.findByText('CEFR theo từ và từ loại')).toBeInTheDocument();
    expect(screen.getByText('A2 · verified')).toBeInTheDocument();
    expect(screen.getByText('Finance & Accounting · Banking · estimated')).toBeInTheDocument();
    expect(screen.getByText('TOEIC list membership')).toBeInTheDocument();
  });
});

interface ApiVocabularyItem {
  id: string;
  canEdit: boolean;
  word: string;
  meaning: string;
  meaningLanguageCode: string;
  definition: string | null;
  partOfSpeech: string | null;
  category: string | null;
  level: 'Beginner' | 'Intermediate' | 'Advanced' | null;
  pronunciations: { scheme: string; value: string }[];
  examples: { sentence: string; translation: string | null }[];
  senses?: {
    partOfSpeech: string | null;
    translation: string;
    englishGloss: string | null;
    cefrClassification?: {
      cefrLevel: string | null;
      classificationStatus: 'VERIFIED' | 'ESTIMATED' | 'UNCLASSIFIED';
      confidence: number | null;
      sourceName: string | null;
    } | null;
    domainClassifications?: {
      isPrimary: boolean;
      classificationStatus: 'VERIFIED' | 'ESTIMATED' | 'UNCLASSIFIED';
      confidence: number | null;
      sourceName: string;
      domain: { slug: string; name: string; parent: { slug: string; name: string } | null };
    }[];
  }[];
  cefrClassifications?: {
    partOfSpeech: string;
    cefrLevel: string | null;
    classificationStatus: 'VERIFIED' | 'ESTIMATED' | 'UNCLASSIFIED';
    confidence: number | null;
    sourceName: string | null;
  }[];
  examTagAssignments?: { sourceName: string; tag: { slug: string; name: string; tagType: 'EXAM' | 'LEARNING' } }[];
}
