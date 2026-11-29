import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LearningStoreProvider } from '../data/LearningStore';
import VocabularyPage from './VocabularyPage';
import FlashcardsPage from './FlashcardsPage';
import QuizPage from './QuizPage';
import { VOCABULARY_BY_LANGUAGE } from '../data/languageContent';

async function clickAndFlush(button: HTMLElement) {
  await act(async () => { fireEvent.click(button); });
}

describe('learning workflows', () => {
  beforeEach(() => window.localStorage.clear());

  it('filters vocabulary and records learned words', () => {
    render(<MemoryRouter><LearningStoreProvider><VocabularyPage /></LearningStoreProvider></MemoryRouter>);
    expect(screen.getByText('eloquent')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mark eloquent as learned' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by learning status' }), { target: { value: 'Learned' } });
    expect(screen.getByText('eloquent')).toBeInTheDocument();
    expect(screen.queryByText('negotiate')).not.toBeInTheDocument();
  });

  it('flips cards and records review answers', async () => {
    render(<LearningStoreProvider><FlashcardsPage /></LearningStoreProvider>);
    await clickAndFlush(screen.getByRole('button', { name: 'Lật thẻ xem nghĩa' }));
    expect(screen.getByText('hùng hồn, lưu loát')).toBeInTheDocument();
    await clickAndFlush(screen.getByRole('button', { name: /Đã nhớ/ }));
    expect(screen.getByText('negotiate')).toBeInTheDocument();
  });

  it('includes saved dictionary words once per UUID in a guest deck', async () => {
    window.localStorage.setItem('votoi.learning-workspace.v1', JSON.stringify({
      profile: {}, preferences: {targetLanguage:'zh-CN'}, progressByLanguage: {'zh-CN': {
        savedEntries: ['copy-a','copy-b'].map(id=>({ id, serverId:'shared-uuid', word:'自定义测试词条', translation:'từ điển', pronunciation:{pinyin:'cídiǎn'} })),
      }},
    }));
    render(<LearningStoreProvider><FlashcardsPage /></LearningStoreProvider>);
    // Bundled cards are tried before later saved records with the same review count.
    for (let index = 0; index < (VOCABULARY_BY_LANGUAGE['zh-CN']?.length ?? 0); index++) {
      await clickAndFlush(screen.getByRole('button',{name:'Lật thẻ xem nghĩa'}));
      await clickAndFlush(screen.getByRole('button',{name:'Đã nhớ'}));
    }
    expect(screen.getByText('自定义测试词条')).toBeInTheDocument();
    await clickAndFlush(screen.getByRole('button',{name:'Lật thẻ xem nghĩa'}));
    await clickAndFlush(screen.getByRole('button',{name:'Đã nhớ'}));
    expect(screen.getByText('Hoàn thành buổi ôn')).toBeInTheDocument();
  });

  it('scores submitted answers and shows explanations', () => {
    render(<LearningStoreProvider><QuizPage /></LearningStoreProvider>);
    fireEvent.click(screen.getByRole('button', { name: /Negotiate$/ }));
    fireEvent.click(screen.getByRole('button',{name:'Câu tiếp'}));
    fireEvent.click(screen.getByRole('button', { name: /a negotiation$/ }));
    fireEvent.click(screen.getByRole('button',{name:'Câu tiếp'}));
    fireEvent.click(screen.getByRole('button', { name: /If I had more time, I would review the notes/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Nộp bài' }));
    expect(screen.getByTestId('quiz-score').textContent?.replace(/\s/g, '')).toBe('3/3');
    expect(screen.getByText(/The second conditional uses if \+ past simple/)).toBeInTheDocument();
  });

  it('can revisit a question and preserves the selected answer', () => {
    render(<LearningStoreProvider><QuizPage/></LearningStoreProvider>);
    fireEvent.click(screen.getByRole('button',{name:/Negotiate$/}));
    fireEvent.click(screen.getByRole('button',{name:'Câu tiếp'}));
    fireEvent.click(screen.getByRole('button',{name:'Đến câu 1'}));
    expect(screen.getByRole('button',{name:/Negotiate$/})).toHaveAttribute('aria-pressed','true');
  });
});
