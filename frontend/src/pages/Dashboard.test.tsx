import { beforeEach, describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import Dashboard from './Dashboard';
import { LearningStoreProvider } from '../data/LearningStore';

describe('VOTOI Dashboard', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  function renderDashboard() {
    return render(
      <BrowserRouter>
        <LearningStoreProvider>
          <Dashboard />
        </LearningStoreProvider>
      </BrowserRouter>,
    );
  }

  it('starts with actual empty progress and working practice destinations', () => {
    renderDashboard();
    expect(screen.getByRole('heading',{name:/Hôm nay học gì nào/})).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByRole('link',{name:/Lật thẻ/})).toHaveAttribute('href','/flashcards');
    expect(screen.getByRole('link',{name:/Bắt đầu/})).toHaveAttribute('href','/quizzes');
  });
  it('saves the featured dictionary entry into the learner collection', () => {
    renderDashboard();
    fireEvent.click(screen.getByRole('button',{name:'Bookmark this vocabulary word'}));
    expect(screen.getByRole('button',{name:'Remove word from saved bookmarks'})).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem('votoi.learning-workspace.v1')!);
    expect(saved.progressByLanguage.en.favoriteWordIds).toHaveLength(1);
  });
});
