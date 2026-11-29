import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Flame, Trophy } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useLearningStore } from '../data/LearningStore';
import { getLearningLanguage } from '../data/languages';
import PageHeader from '../components/ui/PageHeader';
import SegmentedTabs from '../components/ui/SegmentedTabs';
import './exercises.css';

const activityNames: Record<string,string> = { quiz:'Làm quiz', flashcards:'Ôn flashcards', vocabulary:'Học từ vựng', toeic:'TOEIC', Vocabulary:'Từ vựng', Grammar:'Ngữ pháp' };

type InsightPageProps = { calendar?: boolean };

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function InsightsPage({ calendar = false }: InsightPageProps) {
  const store = useLearningStore();
  const auth = useAuth();
  const userId = auth.user?.id ?? null;
  const language = getLearningLanguage(store.preferences.targetLanguage);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const [remoteStats, setRemoteStats] = useState<RemoteStatistics | null>(null);
  const [remoteStatsScope, setRemoteStatsScope] = useState<string | null>(null);
  const [statsError, setStatsError] = useState('');
  const [remoteSessions, setRemoteSessions] = useState<{ id: string; date: string; minutes: number; activity: string; score?: number }[] | null>(null);
  const [remoteSessionsScope, setRemoteSessionsScope] = useState<string | null>(null);
  const [sessionsError, setSessionsError] = useState('');
  const [sessionsLoading, setSessionsLoading] = useState(false);
  useEffect(() => {
    if (!userId) {
      setRemoteStats(null);
      setRemoteStatsScope(null);
      setStatsError('');
      return undefined;
    }
    let active = true;
    setRemoteStats(null);
    setStatsError('');
    void apiRequest<{ statistics: RemoteStatistics }>(`/languages/${encodeURIComponent(language.code)}/statistics?timeZone=${encodeURIComponent(timeZone)}`)
      .then(({ statistics }) => {
        if (active) {
          setRemoteStats(statistics);
          setRemoteStatsScope(`${userId}:${language.code}`);
        }
      })
      .catch((error: unknown) => { if (active) setStatsError(error instanceof ApiError ? error.message : 'Chưa tải được thống kê tài khoản.'); });
    return () => { active = false; };
  }, [language.code, timeZone, userId]);
  const [monthOffset, setMonthOffset] = useState(0);
  const [weekOffset, setWeekOffset] = useState(0);
  const [calendarView, setCalendarView] = useState<'Month' | 'Week'>('Month');
  const selectedMonth = new Date();
  selectedMonth.setDate(1);
  selectedMonth.setMonth(selectedMonth.getMonth() + monthOffset);
  const year = selectedMonth.getFullYear();
  const month = selectedMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const selectedWeekStart = new Date();
  selectedWeekStart.setHours(0, 0, 0, 0);
  selectedWeekStart.setDate(selectedWeekStart.getDate() - selectedWeekStart.getDay() + weekOffset * 7);
  const selectedWeekStartTimestamp = selectedWeekStart.getTime();
  useEffect(() => {
    if (!userId || !calendar) {
      setRemoteSessions(null);
      setRemoteSessionsScope(null);
      setSessionsError('');
      setSessionsLoading(false);
      return undefined;
    }
    const weekStart = new Date(selectedWeekStartTimestamp);
    const from = calendar && calendarView === 'Month'
      ? new Date(year, month, 1)
      : calendar
        ? weekStart
        : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to = calendar && calendarView === 'Month'
      ? new Date(year, month + 1, 0, 23, 59, 59, 999)
      : calendar
        ? new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6, 23, 59, 59, 999)
        : new Date();
    let active = true;
    setRemoteSessions(null);
    setSessionsError('');
    setSessionsLoading(true);
    void loadSessionPages(language.code, from, to)
      .then((items) => {
        if (active) {
          setRemoteSessions(items.map((session) => ({
            id: session.id,
            date: localDateKey(new Date(session.startedAt)),
            minutes: Math.round(session.durationSec / 60),
            activity: session.activity === 'TOEIC' ? 'toeic' : session.activity.toLowerCase(),
            ...(session.score === null ? {} : { score: session.score }),
          })));
          setRemoteSessionsScope(`${userId}:${language.code}`);
        }
      })
      .catch((error: unknown) => {
        if (active) setSessionsError(error instanceof ApiError ? error.message : 'Chưa tải được lịch sử học của tài khoản.');
      })
      .finally(() => { if (active) setSessionsLoading(false); });
    return () => { active = false; };
  }, [calendar, calendarView, language.code, month, selectedWeekStartTimestamp, userId, year]);
  const localSessions = store.currentProgress.sessions;
  const currentScope = userId ? `${userId}:${language.code}` : null;
  const currentRemoteStats = remoteStatsScope === currentScope && userId ? remoteStats : null;
  const currentRemoteSessions = remoteSessionsScope === currentScope && userId ? remoteSessions : null;
  const sessions = useMemo(
    () => currentRemoteSessions ?? (userId ? [] : localSessions),
    [currentRemoteSessions, localSessions, userId],
  );
  const minutesByDate = useMemo(() => sessions.reduce<Record<string, number>>((totals, session) => {
    totals[session.date] = (totals[session.date] ?? 0) + session.minutes;
    return totals;
  }, {}), [sessions]);
  const currentMonthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthMinutes = Object.entries(minutesByDate)
    .filter(([date]) => date.startsWith(currentMonthPrefix))
    .reduce((sum, [, minutes]) => sum + minutes, 0);

  if (calendar) {
    const activeDates = Object.keys(minutesByDate).filter((date) => date.startsWith(currentMonthPrefix)).length;
    const streak = userId ? currentRemoteStats?.streakDays : getCurrentStreak(localSessions.map(item=>item.date));
    const weekStart = selectedWeekStart;
    const days = calendarView === 'Month'
      ? [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => new Date(year, month, index + 1))]
      : Array.from({ length: 7 }, (_, index) => {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + index);
        return date;
      });
    return (
      <div className="exercise-page insights-workspace">
        <PageHeader
          eyebrow={language.name}
          title="Lịch học"
          description={userId ? 'Các buổi học đã lưu cho ngôn ngữ đang chọn.' : 'Lịch học đã lưu trên thiết bị này.'}
          actions={<div className="flex gap-2">
            <Metric label={calendarView === 'Month' ? 'Tháng này' : 'Tuần này'} value={sessionsError || sessionsLoading ? '—' : `${calendarView==='Month'?monthMinutes:Object.values(minutesByDate).reduce((a,b)=>a+b,0)} phút`} />
            <Metric label="Ngày học" value={sessionsError || sessionsLoading ? "—" : String(calendarView==='Month'?activeDates:Object.keys(minutesByDate).length)} />
          </div>}
        />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,.7fr)]">
          <section className="votoi-card p-4 sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">{calendarView === 'Month' ? selectedMonth.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' }) : `${weekStart.toLocaleDateString('vi-VN', { month: 'short', day: 'numeric' })} – ${new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6).toLocaleDateString('vi-VN', { month: 'short', day: 'numeric' })}`}</h2>
                <div className="mt-2">
                  <SegmentedTabs
                    label="Chế độ xem lịch"
                    options={[{ value: 'Month', label: 'Tháng' }, { value: 'Week', label: 'Tuần' }]}
                    value={calendarView}
                    onChange={setCalendarView}
                  />
                </div>
              </div>
              <div className="flex gap-1">
                <button type="button" aria-label={calendarView === 'Month' ? 'Tháng trước' : 'Tuần trước'} onClick={() => calendarView === 'Month' ? setMonthOffset((offset) => offset - 1) : setWeekOffset((offset) => offset - 1)} className="rounded-lg p-2 text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"><ChevronLeft size={17} /></button>
                <button type="button" aria-label={calendarView === 'Month' ? 'Tháng sau' : 'Tuần sau'} onClick={() => calendarView === 'Month' ? setMonthOffset((offset) => offset + 1) : setWeekOffset((offset) => offset + 1)} className="rounded-lg p-2 text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"><ChevronRight size={17} /></button>
              </div>
            </div>
            {sessionsLoading && <p role="status" className="mb-3 text-xs text-slate-500">Đang tải lịch học…</p>}
            {sessionsError && <p role="alert" className="mb-3 text-xs text-rose-700">{sessionsError}</p>}
            <div className="grid grid-cols-7 gap-1.5">
              {['CN','T2','T3','T4','T5','T6','T7'].map((day) => <span key={day} className="pb-2 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-500">{day}</span>)}
              {days.map((dateValue, index) => {
                if (!dateValue) return <span key={`blank-${index}`} />;
                const date = localDateKey(dateValue);
                const minutes = minutesByDate[date] ?? 0;
                const today = date === localDateKey(new Date());
                return <div key={date} title={minutes ? `${minutes} phút học` : 'Chưa ghi nhận buổi học'} className={`flex aspect-square flex-col items-center justify-center rounded-xl border text-xs ${minutes ? 'border-blue-100 bg-blue-50 text-blue-800' : 'border-transparent text-slate-600'} ${today ? 'ring-1 ring-blue-400' : ''}`}>
                  <span>{dateValue.getDate()}</span>{minutes > 0 && <span className="mt-1 h-1 w-1 rounded-full bg-blue-600" />}
                </div>;
              })}
            </div>
          </section>
          <section className="votoi-card p-5">
            <div className="flex items-center gap-2"><Flame size={16} className="text-amber-700" /><h2 className="text-sm font-bold text-slate-900">Chuỗi học</h2></div>
            <p className="mt-4 text-3xl font-bold text-slate-900">{streak ?? "—"} <span className="text-sm font-medium text-slate-500">ngày liên tiếp</span></p>
            <p className="mt-2 text-xs leading-5 text-slate-600">Mỗi ngày hoàn thành một buổi học sẽ nối dài chuỗi của bạn.</p>
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-xs font-semibold text-slate-700">Buổi học gần đây</h3>
              {sessionsLoading
                ? <p role="status" className="mt-2 text-xs text-slate-500">Đang tải…</p>
                : sessionsError
                  ? <p className="mt-2 text-xs text-rose-700">{sessionsError}</p>
                  : sessions.slice(0, 5).length
                    ? <ul className="mt-3 space-y-3">{sessions.slice(0, 5).map((session) => <li key={session.id} className="flex justify-between gap-3 text-xs"><span className="capitalize text-slate-600">{activityNames[session.activity] ?? session.activity}</span><span className="shrink-0 text-slate-500">{session.date} · {session.minutes} phút</span></li>)}</ul>
                    : <p className="mt-2 text-xs text-slate-500">Chưa có buổi học trong khoảng này.</p>}
            </div>
          </section>
        </div>
      </div>
    );
  }

  const now = new Date();
  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (6 - index));
    const key = localDateKey(date);
    return { date: key, day: date.toLocaleDateString('vi-VN', { weekday: 'short' }), minutes: minutesByDate[key] ?? 0 };
  });
  const chartMinutes = lastSevenDays.map((item) =>
    currentRemoteStats?.weeklyActivity.find((activity) => activity.date === item.date)?.minutes ?? (userId ? 0 : item.minutes));
  const maxMinutes = Math.max(1, ...chartMinutes);
  const lastMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const totalMonthSessions = sessions.filter((session) => session.date.startsWith(lastMonthPrefix));
  const averageQuizScore = store.currentProgress.quizScores.length
    ? Math.round(store.currentProgress.quizScores.reduce((sum, score) => sum + score, 0) / store.currentProgress.quizScores.length)
    : null;

  return (
    <div className="exercise-page insights-workspace">
      <PageHeader
        eyebrow={`${language.name} · Tiến trình`}
        title="Thống kê"
        description="Theo dõi thời gian học, vốn từ và kết quả luyện tập."
        actions={<a href="/calendar" className="votoi-secondary-button"><CalendarDays size={16}/> Lịch học</a>}
      />
      {statsError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{statsError}</p>}
      <div className="stats-metrics">
        <Metric label="Thời gian tháng này" value={`${currentRemoteStats?.studyMinutesThisMonth ?? (userId ? '—' : totalMonthSessions.reduce((sum, session) => sum + session.minutes, 0))}${currentRemoteStats || !userId ? ' phút' : ''}`} />
        <Metric label="Từ đã thuộc" value={`${currentRemoteStats?.vocabularyLearned ?? (userId ? '—' : store.currentProgress.learnedWordIds.length)}`} />
        <Metric label="Số bài quiz" value={`${currentRemoteStats?.quizAttempts ?? (userId ? '—' : store.currentProgress.quizScores.length)}`} />
        <Metric label="Điểm trung bình" value={currentRemoteStats ? currentRemoteStats.averageQuizPercent === null ? '—' : `${currentRemoteStats.averageQuizPercent}%` : userId ? '—' : averageQuizScore === null ? '—' : `${averageQuizScore}%`} />
      </div>
      <div className="stats-details">
        <section className="votoi-card p-5 sm:p-6">
          <h2 className="text-sm font-bold text-slate-900">Thời gian học trong 7 ngày</h2>
          {userId && !currentRemoteStats ? <p role="status" className="mt-5 text-sm">{statsError ? 'Chưa có dữ liệu để hiển thị.' : 'Đang tải biểu đồ…'}</p> : chartMinutes.every((minutes) => minutes === 0) ? (
            <div role="status" className="mt-4 flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background px-4 py-5 text-center">
              <p className="text-sm font-semibold text-slate-700">Chưa có buổi học nào</p>
              <p className="mt-1 text-xs text-slate-500">Biểu đồ sẽ cập nhật sau buổi học đầu tiên.</p>
            </div>
          ) : (
            <div role="img" aria-label={`Số phút học từng ngày: ${lastSevenDays.map((item, index) => `${item.day} ${chartMinutes[index]} phút`).join(', ')}`} className="stats-chart mt-5 grid h-44 grid-cols-7 items-end gap-2 sm:gap-3">
              {lastSevenDays.map((item, index) => {
                const minutes = chartMinutes[index];
                return <div key={`${item.day}-${index}`} className="flex h-full min-w-0 flex-col items-center justify-end gap-2">
                  <span className="text-[10px] text-slate-600">{minutes || ''}</span>
                  <div className="flex w-full flex-1 items-end"><div title={`${minutes} phút`} className={`w-full rounded-t-md ${minutes ? 'bg-blue-500' : 'bg-slate-100'}`} style={{ height: minutes ? `${Math.max(4, (minutes / maxMinutes) * 100)}%` : '0%' }} /></div>
                  <span className="text-[10px] text-slate-500">{item.day}</span>
                </div>;
              })}
            </div>
          )}
        </section>
        <section className="votoi-card p-5 sm:p-6">
          <h2 className="stats-heading"><Trophy size={18}/>Kết quả quiz gần đây</h2>
          {currentRemoteStats?.recentQuizAttempts.length
            ? <ul className="mt-4 space-y-3">{currentRemoteStats.recentQuizAttempts.map((attempt, index) => <li key={`${attempt.completedAt}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-surface-soft p-3 text-xs"><span className="text-slate-600">{activityNames[attempt.quiz.category] ?? attempt.quiz.category} · {new Date(attempt.completedAt).toLocaleDateString('vi-VN')}</span><span className="shrink-0 font-semibold text-blue-700">{attempt.maxScore ? Math.round((attempt.score / attempt.maxScore) * 100) : 0}%</span></li>)}</ul>
            : !auth.user && store.currentProgress.quizScores.length
              ? <ul className="mt-4 space-y-3">{store.currentProgress.quizScores.slice(-5).reverse().map((score, index) => <li key={`${score}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-surface-soft p-3 text-xs"><span className="text-slate-600">Lần {store.currentProgress.quizScores.length - index}</span><span className="shrink-0 font-semibold text-blue-700">{score}%</span></li>)}</ul>
            : <p className="mt-3 text-xs leading-5 text-slate-500">Hoàn thành một bài quiz để xem kết quả tại đây.</p>}
        </section>
      </div>
    </div>
  );
}

type RemoteStatistics = {
  streakDays: number;
  vocabularyLearned: number;
  wordsLearnedToday: number;
  todayDate: string;
  studyMinutesThisMonth: number;
  quizAttempts: number;
  averageQuizPercent: number | null;
  bestToeicPercent: number | null;
  weeklyActivity: { date: string; minutes: number }[];
  recentQuizAttempts: { score: number; maxScore: number; completedAt: string; quiz: { category: string } }[];
};

async function loadSessionPages(languageCode: string, from: Date, to: Date) {
  const sessions: { id: string; activity: string; startedAt: string; durationSec: number; score: number | null }[] = [];
  let page = 1;
  let pageCount = 1;
  while (page <= pageCount) {
    const params = new URLSearchParams({
      from: from.toISOString(),
      to: to.toISOString(),
      page: String(page),
      limit: '100',
    });
    const response = await apiRequest<{
      sessions: typeof sessions;
      pagination: { pageCount: number };
    }>(`/languages/${encodeURIComponent(languageCode)}/sessions?${params.toString()}`);
    sessions.push(...response.sessions);
    pageCount = response.pagination.pageCount;
    page += 1;
  }
  return sessions;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl border border-border bg-white px-4 py-3 shadow-card"><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p><p className="mt-1 break-words text-lg font-bold text-slate-900">{value}</p></div>;
}

function getCurrentStreak(dateKeys: string[]): number {
  const dates = new Set(dateKeys);
  const today = new Date();
  if (!dates.has(localDateKey(today))) today.setDate(today.getDate() - 1);
  let count = 0;
  while (dates.has(localDateKey(today))) {
    count += 1;
    today.setDate(today.getDate() - 1);
  }
  return count;
}
