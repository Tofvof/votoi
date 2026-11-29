import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import { LearningStoreProvider } from './data/LearningStore';

describe('application navigation', () => {
  beforeEach(() => window.localStorage.clear());

  function renderApp() {
    return render(
      <MemoryRouter>
        <LearningStoreProvider>
          <App />
        </LearningStoreProvider>
      </MemoryRouter>,
    );
  }

  it('opens the reference navigation and selected language', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('link', { name: 'Từ vựng' }));
    expect(screen.getByRole('heading', { name: 'Từ vựng' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', {name:'Thành tích'}));
    expect(screen.getByRole('heading',{name:'Thành tích của bạn'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name:/Tiếng Trung/}));
    expect(screen.getByRole('button',{name:/Tiếng Trung/})).toHaveAttribute('aria-pressed','true');
    expect(screen.queryByRole('link',{name:/Listening|Assistant/})).not.toBeInTheDocument();
  });
  it('takes global search terms to vocabulary results', () => {
    renderApp();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search words' }), { target: { value: 'negotiate' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(screen.getByRole('searchbox', { name: 'Search vocabulary' })).toHaveValue('negotiate');
  });
});
