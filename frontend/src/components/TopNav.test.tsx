import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../auth/AuthContext';
import TopNav from './TopNav';

const apiMocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  restoreAccessToken: vi.fn(),
  onInvalidSession: vi.fn(() => () => {}),
  setAccessToken: vi.fn(),
}));

vi.mock('../api/client', () => ({
  ...apiMocks,
  ApiError: class ApiError extends Error {},
}));

vi.mock('../data/LearningStore', () => ({
  useLearningStore: () => ({
    preferences: { targetLanguage: 'en', level: 'Intermediate' },
    profile: { name: 'Workspace learner', avatar: '' },
    selectTargetLanguage: vi.fn(),
  }),
}));

function AuthActions() {
  const auth = useAuth();
  return (
    <>
      <span>{auth.user?.email ?? auth.status}</span>
      <button type="button" onClick={() => void auth.logout()}>Test logout</button>
      <button type="button" onClick={() => void auth.login('account-b@example.com', 'password')}>Test login B</button>
    </>
  );
}

describe('TopNav account notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.restoreAccessToken.mockResolvedValue('access-token-a');
  });

  it('clears private notifications on logout and ignores an older account response', async () => {
    let accountB = false;
    let resolveAccountA!: (response: {
      notifications: { id: string; title: string; body: string; readAt: string | null }[];
      pagination: { page: number; pageCount: number; total: number };
    }) => void;
    const delayedAccountA = new Promise<{
      notifications: { id: string; title: string; body: string; readAt: string | null }[];
      pagination: { page: number; pageCount: number; total: number };
    }>((resolve) => { resolveAccountA = resolve; });

    apiMocks.apiRequest.mockImplementation((path: string) => {
      if (path === '/auth/me') {
        return Promise.resolve({
          user: {
            id: accountB ? 'account-b' : 'account-a',
            email: accountB ? 'account-b@example.com' : 'account-a@example.com',
            createdAt: '2025-01-01T00:00:00.000Z',
            profile: null,
            preferences: null,
          },
        });
      }
      if (path === '/auth/logout') return Promise.resolve(undefined);
      if (path === '/auth/login') {
        accountB = true;
        return Promise.resolve({ accessToken: 'access-token-b' });
      }
      if (path === '/notifications?unread=true&page=1&limit=1') {
        return Promise.resolve({ notifications: [], pagination: { page: 1, pageCount: 0, total: 1 } });
      }
      if (path === '/notifications?page=1&limit=50') {
        if (!accountB) return delayedAccountA;
        return Promise.resolve({
          notifications: [{ id: 'b-notice', title: 'Private B notice', body: 'For account B only', readAt: null }],
          pagination: { page: 1, pageCount: 1, total: 1 },
        });
      }
      return Promise.reject(new Error(`Unexpected API request: ${path}`));
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <TopNav />
          <AuthActions />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('account-a@example.com')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle notifications menu' }));
    await waitFor(() => expect(apiMocks.apiRequest).toHaveBeenCalledWith('/notifications?page=1&limit=50'));

    fireEvent.click(screen.getByRole('button', { name: 'Test logout' }));
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(screen.queryByLabelText('Notifications')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Test login B' }));
    expect(await screen.findByText('Private B notice')).toBeInTheDocument();
    resolveAccountA({
      notifications: [{ id: 'a-notice', title: 'Private A notice', body: 'For account A only', readAt: null }],
      pagination: { page: 1, pageCount: 1, total: 1 },
    });

    await waitFor(() => expect(screen.queryByText('Private A notice')).not.toBeInTheDocument());
    expect(screen.getByText('Private B notice')).toBeInTheDocument();
  });
});
