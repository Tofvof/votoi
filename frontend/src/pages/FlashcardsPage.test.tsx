import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FlashcardsPage from './FlashcardsPage';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  recordSession: vi.fn(),
  recordWordReview: vi.fn(),
  registerRemoteWordId: vi.fn(),
  auth: { user: { id: 'account-a' } },
}));

vi.mock('../api/client', () => ({
  ...mocks,
  ApiError: class ApiError extends Error {},
}));

vi.mock('../auth/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('../data/LearningStore', () => ({
  useLearningStore: () => ({
    preferences: { targetLanguage: 'en' },
    currentProgress: { learnedWordIds: [], reviewCountByWord: {}, sessions: [] },
    recordSession: mocks.recordSession,
    recordWordReview: mocks.recordWordReview,
    registerRemoteWordId: mocks.registerRemoteWordId,
  }),
}));

describe('FlashcardsPage cursor continuation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiRequest.mockImplementation((path: string) => {
      if (path === '/languages/en/decks?limit=1') return Promise.resolve({ decks: [{ id: 'deck-a' }] });
      if (path === '/languages/en/flashcards/due?limit=50') {
        return Promise.resolve({
          cards: [{ id: 'card-a', front: 'abandon', back: 'từ bỏ', vocabularyItem: null }],
          nextCursor: 'cursor-a',
        });
      }
      if (path === '/languages/en/flashcards/due?limit=50&cursor=cursor-a') {
        return Promise.resolve({ cards: [], nextCursor: null });
      }
      if (path === '/flashcards/card-a/review') return Promise.resolve(undefined);
      return Promise.reject(new Error(`Unexpected API request: ${path}`));
    });
  });

  it('completes safely when the cursor page is empty', async () => {
    render(<FlashcardsPage />);

    expect(await screen.findByText('abandon')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lật thẻ xem nghĩa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đã nhớ' }));

    expect(await screen.findByText('Hoàn thành buổi ôn')).toBeInTheDocument();
    await waitFor(() => expect(mocks.recordSession).toHaveBeenCalledWith('flashcards', expect.any(Number)));
    expect(screen.queryByText('undefined')).not.toBeInTheDocument();
  });

  it('retries the next page without repeating a saved review', async () => {
    let failed = false;
    const previous = mocks.apiRequest.getMockImplementation()!;
    mocks.apiRequest.mockImplementation((path: string, ...args: unknown[]) => {
      if (path.includes('cursor=cursor-a') && !failed) {
        failed = true;
        return Promise.reject(new Error('network'));
      }
      return previous(path, ...args);
    });
    render(<FlashcardsPage/>);
    await screen.findByText('abandon');
    fireEvent.click(screen.getByRole('button',{name:'Lật thẻ xem nghĩa'}));
    fireEvent.click(screen.getByRole('button',{name:'Đã nhớ'}));
    const retry = await screen.findByRole('button',{name:'Tải các thẻ tiếp theo'});
    expect(mocks.recordSession).not.toHaveBeenCalled();
    fireEvent.click(retry);
    await screen.findByText('Hoàn thành buổi ôn');
    expect(mocks.apiRequest.mock.calls.filter(([path])=>path === '/flashcards/card-a/review')).toHaveLength(1);
    expect(mocks.recordSession).toHaveBeenCalledTimes(1);
  });
});
