import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import QuizPage from './QuizPage';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  recordSession: vi.fn(),
}));

vi.mock('../api/client', () => ({
  apiRequest: mocks.apiRequest,
  ApiError: class ApiError extends Error {},
}));

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'learner-1' }, status: 'authenticated' }),
}));

vi.mock('../data/LearningStore', () => ({
  useLearningStore: () => ({
    preferences: { targetLanguage: 'en' },
    recordSession: mocks.recordSession,
  }),
}));

describe('quiz creation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiRequest.mockImplementation((path: string) => {
      if (path.startsWith('/languages/en/quizzes')) return Promise.resolve({ quizzes: [] });
      if (path === '/quizzes') return Promise.resolve({
        quiz: {
          id: 'created-quiz',
          title: 'My first quiz',
          category: 'Vocabulary',
          difficulty: 'Beginner',
          questions: [{
            id: 'created-question',
            prompt: 'Which answer is correct?',
            options: ['First', 'Second', 'Third', 'Fourth'],
            explanation: 'The second option is correct.',
          }],
        },
      });
      throw new Error(`Unexpected API request: ${path}`);
    });
  });

  it('saves a private quiz and starts it using the server response', async () => {
    render(<QuizPage />);
    await screen.findByText('Chưa có bài quiz phù hợp.');
    fireEvent.click(screen.getByRole('button', { name: /Tạo bài quiz/ }));
    fireEvent.change(screen.getByLabelText('Tên bài quiz'), { target: { value: 'My first quiz' } });
    fireEvent.change(screen.getByLabelText('Nội dung câu hỏi'), { target: { value: 'Which answer is correct?' } });
    for (let option = 1; option <= 4; option += 1) {
      fireEvent.change(screen.getByLabelText(`Lựa chọn ${option} cho câu 1`), { target: { value: `Option ${option}` } });
    }
    fireEvent.click(screen.getByLabelText('Đáp án 2 đúng cho câu 1'));
    const saveButton = screen.getByRole('button', { name: 'Lưu và làm bài' });
    expect((saveButton.closest('form') as HTMLFormElement).checkValidity()).toBe(true);
    await act(async () => { fireEvent.click(saveButton); });

    expect(await screen.findByText('Which answer is correct?')).toBeInTheDocument();
    await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledWith('/quizzes', expect.objectContaining({ method: 'POST' })));
    const requestBody = JSON.parse(mocks.apiRequest.mock.calls.find(([path]) => path === '/quizzes')?.[1].body as string);
    expect(requestBody).toMatchObject({
      languageCode: 'en',
      title: 'My first quiz',
      questions: [{ prompt: 'Which answer is correct?', options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'], correctOption: 1 }],
    });
  });
});
