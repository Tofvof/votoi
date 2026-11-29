import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

const apiMocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  restoreAccessToken: vi.fn(),
  onInvalidSession: vi.fn(() => () => {}),
  setAccessToken: vi.fn(),
}));

vi.mock('../api/client', () => apiMocks);

function AuthStatus() {
  const auth = useAuth();
  const [error, setError] = useState('');
  return (
    <>
      <span>{auth.status}</span>
      <span>{auth.user?.email}</span>
      <button type="button" onClick={() => void auth.logout().catch(() => setError('Sign-out failed'))}>Sign out</button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

describe('AuthProvider logout', () => {
  beforeEach(() => {
    apiMocks.restoreAccessToken.mockResolvedValue('access-token');
    apiMocks.apiRequest.mockImplementation((path: string) => {
      if (path === '/auth/me') {
        return Promise.resolve({
          user: {
            id: 'user-id',
            email: 'learner@example.com',
            createdAt: '2025-01-01T00:00:00.000Z',
            profile: null,
            preferences: null,
          },
        });
      }
      return Promise.reject(new Error('Network unavailable'));
    });
  });

  it('keeps the active account visible when server logout fails', async () => {
    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>,
    );

    expect(await screen.findByText('learner@example.com')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-out failed');
    expect(screen.getByText('authenticated')).toBeInTheDocument();
    expect(screen.getByText('learner@example.com')).toBeInTheDocument();
    expect(apiMocks.setAccessToken).not.toHaveBeenCalledWith(null);
  });

  it('clears the authenticated state after confirmed server logout', async () => {
    apiMocks.apiRequest.mockImplementation((path: string) => {
      if (path === '/auth/me') {
        return Promise.resolve({
          user: {
            id: 'user-id',
            email: 'learner@example.com',
            createdAt: '2025-01-01T00:00:00.000Z',
            profile: null,
            preferences: null,
          },
        });
      }
      if (path === '/auth/logout') return Promise.resolve(undefined);
      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });

    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>,
    );

    expect(await screen.findByText('learner@example.com')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(screen.queryByText('learner@example.com')).not.toBeInTheDocument();
    expect(apiMocks.setAccessToken).toHaveBeenLastCalledWith(null);
  });
});
