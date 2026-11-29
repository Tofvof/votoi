import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Home, BookOpen, Library, Layers, ListChecks, BarChart2, Trophy, Settings, ChevronLeft, ChevronRight, LogIn, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useLearningStore } from '../data/LearningStore';

export interface NavItem {
  name: string;
  path: string;
  icon: ReactNode;
  implemented: boolean;
}

export const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
  { label: 'Góc học tập', items: [
    { name: 'Trang chủ', path: '/', icon: <Home size={19} />, implemented: true },
    { name: 'Từ điển', path: '/dictionary', icon: <Library size={19} />, implemented: true },
    { name: 'Từ vựng', path: '/vocabulary', icon: <BookOpen size={19} />, implemented: true },
    { name: 'Flashcards', path: '/flashcards', icon: <Layers size={19} />, implemented: true },
    { name: 'Làm quiz', path: '/quizzes', icon: <ListChecks size={19} />, implemented: true },
  ] },
  { label: 'Cá nhân', items: [
    { name: 'Thống kê', path: '/statistics', icon: <BarChart2 size={19} />, implemented: true },
    { name: 'Thành tích', path: '/achievements', icon: <Trophy size={19} />, implemented: true },
    { name: 'Cài đặt', path: '/settings', icon: <Settings size={19} />, implemented: true },
  ] },

];

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  isCollapsed?: boolean;
  onToggleCollapsed?: () => void;
}

export default function Sidebar({
  isOpen = false,
  onClose,
  isCollapsed = false,
  onToggleCollapsed,
}: SidebarProps) {
  const auth = useAuth();
  const store = useLearningStore();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) onClose?.();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  const navContent = (collapsed: boolean, mobile = false) => (
    <div className="concept-rail flex h-full flex-col">
      <div className={`relative flex h-[68px] shrink-0 items-center border-b border-border ${collapsed ? 'justify-between px-2' : 'justify-between px-4'}`}>
        <Link to="/" onClick={mobile ? onClose : undefined} aria-label="VOTOI home" className="flex min-w-0 items-center gap-3">
          <span className={`flex shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ${collapsed ? 'h-7 w-7' : 'h-9 w-9'}`}>
            <BookOpen size={24} strokeWidth={2.2} />
          </span>
          {!collapsed && <span className="min-w-0">
            <span className="block text-[23px] font-black tracking-tight text-slate-900">VOTOI</span>
            <span className="mt-0.5 block text-[10px] font-medium text-slate-500">Học ngoại ngữ</span>
          </span>}
        </Link>
        {!mobile && onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`hidden items-center justify-center rounded-xl text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 md:flex ${collapsed ? 'h-6 w-6' : 'h-8 w-8'}`}
          >
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        )}
        {mobile && onClose && (
          <button type="button" onClick={onClose} aria-label="Close sidebar navigation" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X size={18} />
          </button>
        )}
      </div>

      <nav aria-label="Main navigation" className={`flex-1 space-y-6 overflow-y-auto py-5 ${collapsed ? 'px-2' : 'px-3'}`}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            {!collapsed && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">{section.label}</p>}
            <ul className="space-y-1">
              {section.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.path === '/'}
                    onClick={(event) => {
                      if (!item.implemented) {
                        event.preventDefault();
                      } else if (mobile) {
                        onClose?.();
                      }
                    }}
                    title={collapsed ? item.name : undefined}
                    aria-label={collapsed ? item.name : undefined}
                    className={({ isActive }) =>
                      `group flex min-h-10 items-center rounded-xl text-[13px] font-medium transition-colors ${
                        collapsed ? 'justify-center px-2' : 'gap-3 px-3'
                      } ${
                        isActive
                          ? 'concept-selected'
                          : 'text-slate-600 hover:bg-blue-50/60 hover:text-slate-900'
                      } ${!item.implemented ? 'cursor-not-allowed opacity-50' : ''}`
                    }
                  >
                    <span className="shrink-0">{item.icon}</span>
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{item.name}</span>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {!collapsed && <img className="rail-cat" src="/votoi-cat.png" alt="" />}

      <div className={`border-t border-border py-3 ${collapsed ? 'px-2' : 'px-3'}`}>
        <Link
          to={auth.user ? '/profile' : '/login'}
          onClick={mobile ? onClose : undefined}
          title={collapsed ? (auth.user ? store.profile.name : 'Sign in') : undefined}
          className={`flex min-h-11 items-center rounded-xl transition hover:bg-blue-50/60 ${collapsed ? 'justify-center px-2' : 'gap-3 px-2'}`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
            {store.profile.avatar ? <img src={store.profile.avatar} alt="" className="h-full w-full object-cover" /> : store.profile.name.slice(0, 2).toUpperCase()}
          </span>
          {!collapsed && <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-slate-800">{auth.user ? store.profile.name : 'Khách'}</span>
            <span className="mt-0.5 block truncate text-[10px] text-slate-500">{auth.user ? store.preferences.level : 'Học trên thiết bị'}</span>
          </span>}
          {!collapsed && (auth.user ? <Settings size={15} className="text-slate-400" /> : <LogIn size={15} className="text-slate-400" />)}
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside className={`sticky top-0 hidden h-screen shrink-0 md:block ${isCollapsed ? 'w-[72px]' : 'w-[218px]'}`}>
        {navContent(isCollapsed)}
      </aside>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button type="button" aria-label="Close navigation" onClick={onClose} className="absolute inset-0 bg-slate-950/25" />
          <aside className="relative z-10 h-full w-[min(18rem,88vw)] animate-fade-in shadow-xl">
            {navContent(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
