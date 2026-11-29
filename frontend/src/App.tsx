import { useEffect, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import TopNav from './components/TopNav';
import Dashboard from './pages/Dashboard';
import VocabularyPage from './pages/VocabularyPage';
import FlashcardsPage from './pages/FlashcardsPage';
import QuizPage from './pages/QuizPage';
import InsightsPage from './pages/InsightsPage';
import SettingsPage from './pages/SettingsPage';
import AuthPage from './pages/AuthPage';
import PasswordRecoveryPage from './pages/PasswordRecoveryPage';
import { useAuth } from './auth/AuthContext';
import { useLearningStore } from './data/LearningStore';

export default function App() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const auth = useAuth();
  const { preferences, storageNotice } = useLearningStore();
  const location = useLocation();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = 'light';
  }, [preferences.theme]);

  if (auth.status === 'loading') return <main role="status" className="studio-main">Đang mở VOTOI…</main>;

  return (
    <div className="flex min-h-screen bg-background text-slate-900 antialiased">
      <Sidebar
        isOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        isCollapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((collapsed) => !collapsed)}
      />

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <TopNav onToggleSidebar={() => setMobileSidebarOpen((prev) => !prev)} />
        <main className="studio-main min-w-0 flex-1">
          {storageNotice && <div role="status" className="mx-auto mb-4 max-w-7xl rounded-xl border border-amber-500/20 bg-amber-50 px-4 py-3 text-xs text-amber-800">{storageNotice}</div>}
          <div key={JSON.stringify([location.pathname, auth.user?.id, preferences.targetLanguage])} className="votoi-page-transition">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/vocabulary" element={<VocabularyPage />} />
              <Route path="/achievements" element={<Dashboard achievements />} />
              <Route path="/dictionary" element={<VocabularyPage dictionary />} />
              <Route path="/flashcards" element={<FlashcardsPage />} />
              <Route path="/quizzes" element={<QuizPage />} />
              <Route path="/calendar" element={<InsightsPage calendar />} />
              <Route path="/statistics" element={<InsightsPage />} />
              <Route path="/settings" element={<SettingsPage initialTab="learning" />} />
              <Route path="/profile" element={<SettingsPage initialTab="profile" />} />
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route path="/forgot-password" element={<PasswordRecoveryPage />} />
              <Route path="/reset-password" element={<PasswordRecoveryPage reset />} />
              <Route path="*" element={<Dashboard />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  );
}
