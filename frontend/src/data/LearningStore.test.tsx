import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext';
import { LearningStoreProvider, useLearningStore } from './LearningStore';
import { LEARNING_LANGUAGES } from './languages';

const authApi = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  restoreAccessToken: vi.fn(),
  onInvalidSession: vi.fn(() => () => {}),
  setAccessToken: vi.fn(),
}));

vi.mock('../api/client', () => authApi);

function StoreControls() {
  const store = useLearningStore();
  return (
    <div>
      <p data-testid="email">{store.profile.email}</p>
      <p data-testid="target">{store.preferences.targetLanguage}</p>
      <p data-testid="favorites">{store.currentProgress.favoriteWordIds.join(',')}</p>
      <button type="button" onClick={() => store.toggleFavorite('eloquent')}>Favorite current word</button>
      <button type="button" onClick={() => store.selectTargetLanguage('zh-CN')}>Switch to Mandarin</button>
      <button type="button" onClick={() => store.selectTargetLanguage('en')}>Switch to English</button>
    </div>
  );
}

describe('multilingual learning workspace', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('exposes all requested language choices without claiming unverified lessons exist', () => {
    expect(LEARNING_LANGUAGES.map(({ code }) => code)).toEqual(['en', 'zh-CN']);
    expect(LEARNING_LANGUAGES.filter(({ contentAvailable }) => contentAvailable).map(({ code }) => code)).toEqual(['en', 'zh-CN']);
  });

  it('keeps vocabulary progress separate by target language and persists selection', async () => {
    const view = render(<LearningStoreProvider><StoreControls /></LearningStoreProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Favorite current word' }));
    expect(screen.getByTestId('favorites')).toHaveTextContent('eloquent');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Mandarin' }));
    expect(screen.getByTestId('target')).toHaveTextContent('zh-CN');
    expect(screen.getByTestId('favorites')).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole('button', { name: 'Favorite current word' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch to English' }));
    expect(screen.getByTestId('favorites')).toHaveTextContent('eloquent');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Mandarin' }));
    await waitFor(() => expect(window.localStorage.getItem('votoi.learning-workspace.v1')).toContain('"targetLanguage":"zh-CN"'));
    view.unmount();
    render(<LearningStoreProvider><StoreControls /></LearningStoreProvider>);
    expect(screen.getByTestId('target')).toHaveTextContent('zh-CN');
    expect(screen.getByTestId('favorites')).toHaveTextContent('eloquent');
  });

  it('hydrates authenticated startup from one account and a bounded session page', async () => {
    authApi.restoreAccessToken.mockResolvedValue('access-token');
    authApi.apiRequest.mockImplementation((path: string) => {
      if (path === '/auth/me') {
        return Promise.resolve({
          user: {
            id: 'user-id',
            email: 'learner@example.com',
            createdAt: '2025-01-01T00:00:00.000Z',
            profile: { fullName: 'Learner', username: null, avatarUrl: null },
            preferences: {
              nativeLanguageCode: 'vi',
              activeLanguageCode: 'en',
              interfaceLanguageCode: 'en',
              dailyGoalWords: 10,
              dailyGoalMinutes: 20,
              theme: 'light',
              topics: [],
            },
          },
        });
      }
      if (path === '/users/me') {
        return Promise.resolve({
          user: {
            id: 'user-id',
            email: 'learner@example.com',
            createdAt: '2025-01-01T00:00:00.000Z',
            profile: { fullName: 'Learner', username: null, avatarUrl: null },
            preferences: { activeLanguageCode: 'en' },
            notificationPreferences: {},
            legacyImport: null,
            languages: [{ languageCode: 'en', level: 'Intermediate' }],
          },
        });
      }
      if (path === '/languages/en/sessions?page=1&limit=50') return Promise.resolve({ sessions: [] });
      return Promise.reject(new Error(`Unexpected startup request: ${path}`));
    });

    render(
      <AuthProvider>
        <LearningStoreProvider><StoreControls /></LearningStoreProvider>
      </AuthProvider>,
    );

    expect(await screen.findByTestId('email')).toHaveTextContent('learner@example.com');
    await waitFor(() => expect(authApi.apiRequest).toHaveBeenCalledTimes(3));
    expect(authApi.apiRequest.mock.calls.map(([path]) => path)).toEqual([
      '/auth/me',
      '/users/me',
      '/languages/en/sessions?page=1&limit=50',
    ]);
  });
});
