import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Check, ChevronDown, Menu, Search } from 'lucide-react';
import { useLearningStore } from '../data/LearningStore';
import { LEARNING_LANGUAGES } from '../data/languages';
import { useAuth } from '../auth/AuthContext';
import { apiRequest, ApiError } from '../api/client';

interface TopNavProps {
  onToggleSidebar?: () => void;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  readAt: string | null;
}

interface NotificationPage {
  notifications: NotificationItem[];
  pagination: { page: number; pageCount: number; total: number };
}

export default function TopNav({ onToggleSidebar }: TopNavProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationOwnerId, setNotificationOwnerId] = useState<string | null>(null);
  const [notificationPage, setNotificationPage] = useState(1);
  const [notificationPageCount, setNotificationPageCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [authError, setAuthError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const notificationRequestId = useRef(0);
  const location = useLocation();
  const navigate = useNavigate();
  const store = useLearningStore();
  const auth = useAuth();
  const userId = auth.user?.id ?? null;
  const currentUserId = useRef(userId);
  currentUserId.current = userId;
  const visibleNotifications = notificationOwnerId === userId && userId ? notifications : [];

  useEffect(() => {
    setSearchTerm(location.pathname === '/vocabulary'
      ? new URLSearchParams(location.search).get('search') ?? ''
      : '');
  }, [location.pathname, location.search]);

  useEffect(() => {
    setNotifications([]);
    setNotificationOwnerId(null);
    setNotificationPage(1);
    setNotificationPageCount(0);
    setUnreadCount(0);
    setNotificationLoading(false);
    setNotificationError('');
  }, [userId]);

  useEffect(() => {
    if (!notificationsOpen || !userId) return undefined;
    let active = true;
    const requestId = ++notificationRequestId.current;
    setNotificationLoading(true);
    setNotificationError('');
    void Promise.all([
      apiRequest<NotificationPage>('/notifications?page=1&limit=50'),
      apiRequest<NotificationPage>('/notifications?unread=true&page=1&limit=1'),
    ])
      .then(([page, unreadPage]) => {
        if (!active || notificationRequestId.current !== requestId || currentUserId.current !== userId) return;
        setNotifications(page.notifications);
        setNotificationOwnerId(userId);
        setNotificationPage(page.pagination.page);
        setNotificationPageCount(page.pagination.pageCount);
        setUnreadCount(unreadPage.pagination.total);
      })
      .catch((error: unknown) => {
        if (active && notificationRequestId.current === requestId && currentUserId.current === userId) {
          setNotificationError(error instanceof ApiError ? error.message : 'Notifications could not be loaded.');
        }
      })
      .finally(() => {
        if (active && notificationRequestId.current === requestId) setNotificationLoading(false);
      });
    return () => {
      active = false;
      if (notificationRequestId.current === requestId) notificationRequestId.current += 1;
    };
  }, [notificationsOpen, userId]);

  const loadMoreNotifications = async () => {
    if (!userId || notificationPage >= notificationPageCount) return;
    const requestedUserId = userId;
    const requestId = ++notificationRequestId.current;
    setNotificationLoading(true);
    setNotificationError('');
    try {
      const page = await apiRequest<NotificationPage>(`/notifications?page=${notificationPage + 1}&limit=50`);
      if (notificationRequestId.current !== requestId || currentUserId.current !== requestedUserId) return;
      setNotifications((items) => [...items, ...page.notifications]);
      setNotificationPage(page.pagination.page);
      setNotificationPageCount(page.pagination.pageCount);
    } catch (error) {
      if (currentUserId.current === requestedUserId) {
        setNotificationError(error instanceof ApiError ? error.message : 'More notifications could not be loaded.');
      }
    } finally {
      if (notificationRequestId.current === requestId) setNotificationLoading(false);
    }
  };

  const markAllRead = async () => {
    if (!userId) return;
    const requestedUserId = userId;
    setNotificationError('');
    try {
      await apiRequest<{ updated: number }>('/notifications/read-all', { method: 'PATCH' });
      if (currentUserId.current !== requestedUserId) return;
      setNotifications((items) => items.map((item) => ({ ...item, readAt: new Date().toISOString() })));
      setUnreadCount(0);
    } catch (error) {
      if (currentUserId.current === requestedUserId) setNotificationError(error instanceof ApiError ? error.message : 'Could not update notifications.');
    }
  };

  const markRead = async (id: string) => {
    if (!userId) return;
    const requestedUserId = userId;
    const wasUnread = visibleNotifications.some((item) => item.id === id && !item.readAt);
    setNotificationError('');
    try {
      await apiRequest<void>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
      if (currentUserId.current !== requestedUserId) return;
      setNotifications((items) => items.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      if (wasUnread) setUnreadCount((count) => Math.max(0, count - 1));
    } catch (error) {
      if (currentUserId.current === requestedUserId) setNotificationError(error instanceof ApiError ? error.message : 'Could not update this notification.');
    }
  };

  return (
    <header className="votoi-glass-floating sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Open navigation sidebar"
            className="rounded-xl p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 md:hidden"
          >
            <Menu size={19} />
          </button>
        )}
        <div className="language-tabs" aria-label="Ngôn ngữ học">
          {LEARNING_LANGUAGES.map((language) => <button key={language.code} type="button" aria-pressed={store.preferences.targetLanguage === language.code} onClick={() => void store.selectTargetLanguage(language.code)}>
            <span className="lang-symbol" aria-hidden="true">{language.code === 'en' ? 'En' : '文'}</span>{language.name}
            {store.preferences.targetLanguage === language.code && <Check size={13} />}
          </button>)}
        </div>
        <form
          role="search"
          className="top-search relative hidden w-48 xl:block"
          onSubmit={(event) => {
            event.preventDefault();
            const term = searchTerm.trim();
            if (term) navigate(`/dictionary?search=${encodeURIComponent(term)}`);
          }}
        >
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Search words"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Tra từ nhanh…"
            className="votoi-input h-10 bg-slate-50 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:bg-white"
          />
        </form>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotificationsOpen((open) => !open)}
            aria-label="Toggle notifications menu"
            aria-expanded={notificationsOpen}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-transparent text-slate-500 transition hover:border-border hover:bg-blue-50 hover:text-blue-700"
          >
            <Bell size={17} />
            {userId && notificationOwnerId === userId && unreadCount > 0 && <span aria-label={`${unreadCount} unread notifications`} className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white" />}
          </button>
          {notificationsOpen && !auth.user && <section aria-label="Thông báo" className="votoi-card absolute right-0 z-50 mt-2 w-52 p-4 text-sm">
            <Link to="/login" onClick={() => setNotificationsOpen(false)} className="text-blue-700">Đăng nhập để xem thông báo</Link>
          </section>}
          {notificationsOpen && auth.user && (
            <section aria-label="Notifications" className="votoi-card votoi-glass-floating absolute right-0 z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] animate-fade-in p-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h2 className="text-sm font-semibold text-slate-900">Thông báo</h2>
                {unreadCount > 0 && (
                  <button type="button" onClick={() => void markAllRead()} className="text-xs font-semibold text-blue-700 hover:text-blue-800">
                    Đánh dấu tất cả đã đọc
                  </button>
                )}
              </div>
              {notificationError && <p role="alert" className="py-3 text-xs text-rose-700">{notificationError}</p>}
              {notificationLoading && !visibleNotifications.length && <p role="status" className="py-4 text-center text-xs text-slate-500">Đang tải thông báo…</p>}
              {visibleNotifications.length ? (
                <ul className="max-h-64 space-y-2 overflow-auto py-3">
                  {visibleNotifications.map((item) => (
                    <li key={item.id} className={`rounded-lg border p-3 ${item.readAt ? 'border-slate-200' : 'border-blue-100 bg-blue-50/60'}`}>
                      <p className="text-xs font-semibold text-slate-800">{item.title}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">{item.body}</p>
                      {!item.readAt && <button type="button" onClick={() => void markRead(item.id)} className="mt-2 text-xs font-semibold text-blue-700">Mark read</button>}
                    </li>
                  ))}
                </ul>
              ) : (
                !notificationLoading && <div className="py-5 text-center">
                  <p className="text-xs font-semibold text-slate-800">Chưa có thông báo</p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">Thông báo mới của bạn sẽ xuất hiện ở đây.</p>
                </div>
              )}
              {notificationPage < notificationPageCount && <button type="button" onClick={() => void loadMoreNotifications()} disabled={notificationLoading} className="w-full border-t border-border py-2 text-center text-xs font-medium text-blue-700 disabled:text-slate-400">{notificationLoading ? 'Đang tải…' : 'Xem thêm'}</button>}
              <button type="button" onClick={() => setNotificationsOpen(false)} className="w-full border-t border-border pt-2 text-center text-xs font-medium text-slate-500 hover:text-slate-900">
                Đóng
              </button>
            </section>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setUserMenuOpen((open) => !open)}
            aria-label="Toggle user profile menu"
            aria-expanded={userMenuOpen}
            className="flex items-center gap-2 rounded-xl border border-transparent p-1.5 transition hover:border-border hover:bg-blue-50/60 sm:px-2.5 sm:py-1.5"
          >
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
              {store.profile.avatar ? <img src={store.profile.avatar} alt="" className="h-full w-full object-cover" /> : store.profile.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block text-xs font-semibold leading-none text-slate-800">{auth.user ? store.profile.name : 'Khách'}</span>
              <span className="mt-1 block text-[10px] leading-none text-slate-500">{auth.user ? store.preferences.level : 'Học trên thiết bị'}</span>
            </span>
            <ChevronDown size={14} className="hidden text-slate-400 sm:block" />
          </button>
          {userMenuOpen && (
            <section aria-label="User menu" className="votoi-card votoi-glass-floating absolute right-0 z-50 mt-2 w-56 animate-fade-in p-3">
              <div className="border-b border-border px-2 py-2">
                <p className="text-xs font-semibold text-slate-900">{store.profile.name}</p>
                <p className="text-xs text-slate-500">Trình độ · {{ Beginner: 'Cơ bản', Intermediate: 'Trung cấp', Advanced: 'Nâng cao' }[store.preferences.level]}</p>
              </div>
              <div className="space-y-1 pt-2 text-xs text-slate-700">
                <Link to="/profile" onClick={() => setUserMenuOpen(false)} className="block rounded-md px-2 py-2 hover:bg-slate-50">Hồ sơ</Link>
                <Link to="/settings" onClick={() => setUserMenuOpen(false)} className="block rounded-md px-2 py-2 hover:bg-slate-50">Cài đặt học tập</Link>
                {auth.user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      void auth.logout()
                        .then(() => setUserMenuOpen(false))
                        .catch(() => setAuthError('Chưa đăng xuất được. Vui lòng thử lại.'));
                    }}
                    className="block w-full rounded-md px-2 py-2 text-left text-rose-700 hover:bg-rose-50"
                  >
                    Đăng xuất
                  </button>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setUserMenuOpen(false)} className="block rounded-md px-2 py-2 hover:bg-slate-50">Đăng nhập</Link>
                    <Link to="/register" onClick={() => setUserMenuOpen(false)} className="block rounded-md px-2 py-2 hover:bg-slate-50">Tạo tài khoản</Link>
                  </>
                )}
                {authError && <p role="status" className="px-2 pt-1 text-xs text-amber-700">{authError}</p>}
              </div>
              <button type="button" onClick={() => setUserMenuOpen(false)} className="mt-2 w-full border-t border-border px-2 pt-2 text-left text-xs font-medium text-slate-500 hover:text-slate-900">
                Đóng menu
              </button>
            </section>
          )}
        </div>
      </div>
    </header>
  );
}
