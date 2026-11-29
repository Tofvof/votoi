import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import InsightsPage from './InsightsPage';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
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
    currentProgress: {
      sessions: [{ id: 'local-session', date: localDateKey(), minutes: 45, activity: 'quiz' }],
      quizScores: [],
      learnedWordIds: [],
      toeicScores: [],
    },
  }),
}));

function localDateKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

describe('InsightsPage account history', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiRequest.mockRejectedValue(new Error('Network unavailable'));
  });

  it('does not present browser-local sessions as account calendar history after a request failure', async () => {
    render(<InsightsPage calendar />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa tải được lịch sử học của tài khoản.');
    expect(screen.getByText('Tháng này')).toBeInTheDocument();
    expect(screen.queryByTitle('45 phút học')).not.toBeInTheDocument();
  });
});
