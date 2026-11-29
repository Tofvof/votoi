import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BookOpen, CalendarDays, Check, Circle, Flame, Layers, ListChecks, Sparkles, Trophy } from 'lucide-react';
import { useLearningStore } from '../data/LearningStore';
import { getLearningLanguage } from '../data/languages';
import WordOfDay from '../components/WordOfDay';
import type { ComponentProps } from 'react';
import { VOCABULARY_BY_LANGUAGE } from '../data/languageContent';
import { useAuth } from '../auth/AuthContext';
import { apiRequest, ApiError } from '../api/client';

export default function Dashboard({ achievements = false }: { achievements?: boolean }) {

  const store = useLearningStore();
  const registerRemoteWordId = store.registerRemoteWordId;
  const auth = useAuth();
  const language = getLearningLanguage(store.preferences.targetLanguage);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const [serverWord, setServerWord] = useState<DashboardWordOfDay | null>(null);
  const [serverWordError, setServerWordError] = useState('');
  const [serverWordLoading, setServerWordLoading] = useState(false);
  const [savedWords, setSavedWords] = useState<{ id: string; word: string; meaning: string }[]>([]);
  const [serverLearnedCount, setServerLearnedCount] = useState(0);
  const [serverStats, setServerStats] = useState<DashboardStatistics | null>(null);
  const [serverDataScope, setServerDataScope] = useState<string | null>(null);
  useEffect(() => {
    if (!auth.user) {
      setServerWord(null);
      setServerWordError('');
      setSavedWords([]);
      setServerLearnedCount(0);
      setServerStats(null);
      setServerDataScope(null);
      return undefined;
    }
    let active = true;
    setServerWordLoading(true);
    setServerWordError('');
    setServerStats(null);
    setServerWord(null);
    setSavedWords([]);
    setServerLearnedCount(0);
    setServerDataScope(null);
    void Promise.all([
      apiRequest<{ items: {
        id: string;
        word: string;
        canEdit: boolean;
        meaning: string;
        meaningLanguageCode: string;
        definition: string | null;
        partOfSpeech: string | null;
        pronunciations: { scheme: string; value: string }[];
        examples: { sentence: string; translation: string | null; translationLanguageCode: string | null }[];
        progress: { isLearned: boolean; isFavorite: boolean; reviewCount: number; lastReviewedAt: string | null } | null;
      }[]; total: number }>(`/vocabulary?languageCode=${encodeURIComponent(language.code)}&limit=1&daily=true`),
      apiRequest<{ items: { id: string; word: string; meaning: string }[] }>(`/vocabulary?languageCode=${encodeURIComponent(language.code)}&favorite=true&limit=3`),
      apiRequest<{ statistics: DashboardStatistics & { vocabularyLearned: number } }>(`/languages/${encodeURIComponent(language.code)}/statistics?timeZone=${encodeURIComponent(timeZone)}`),
    ])
      .then(([{ items }, saved, { statistics }]) => {
        if (!active) return;
        setServerDataScope(`${auth.user!.id}:${language.code}`);
        setSavedWords(saved.items);
        setServerLearnedCount(statistics.vocabularyLearned);
        setServerStats(statistics);
        const selected = items.find((item) => !item.progress?.isLearned) ?? items[0];
        if (!selected) {
          setServerWord(null);
          return;
        }
        const ipa = selected.pronunciations.find(({ scheme }) => scheme === (language.code === 'en' ? 'IPA' : 'PINYIN'))?.value ?? '';
        const example = selected.examples[0];
        const knownWord = !selected.canEdit
          ? VOCABULARY_BY_LANGUAGE[language.code]?.find((entry) => entry.word.toLocaleLowerCase(language.code) === selected.word.toLocaleLowerCase(language.code))
          : undefined;
        const wordId = knownWord?.id ?? selected.id;
        registerRemoteWordId(language.code, wordId, selected.id, selected.progress);
        setServerWord({
          wordId,
          languageCode: language.code,
          meaningLanguageCode: selected.meaningLanguageCode.toUpperCase(),
          exampleLanguageCode: example?.translationLanguageCode?.toUpperCase() ?? selected.meaningLanguageCode.toUpperCase(),
          word: selected.word,
          ipa,
          partOfSpeech: selected.partOfSpeech ?? '',
          vietnamese: selected.meaning,
          definition: selected.definition ?? '',
          exampleEn: example?.sentence ?? '',
          exampleVi: example?.translation ?? '',
        });
      })
      .catch((error: unknown) => {
        if (active) {
          setServerWord(null);
          setSavedWords([]);
          setServerLearnedCount(0);
          setServerStats(null);
          setServerDataScope(`${auth.user!.id}:${language.code}`);
          setServerWordError(error instanceof ApiError ? error.message : 'Word of the day could not be loaded from your account.');
        }
      })
      .finally(() => { if (active) setServerWordLoading(false); });
    return () => { active = false; };
  }, [auth.user, language.code, registerRemoteWordId, timeZone]);
  const serverDataIsCurrent = Boolean(auth.user && serverDataScope === `${auth.user.id}:${language.code}`);
  const currentServerWord = serverDataIsCurrent ? serverWord : null;
  const currentServerWordError = serverDataIsCurrent ? serverWordError : '';
  const currentServerStats = serverDataIsCurrent ? serverStats : null;
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const dailyGoalWords = store.preferences.dailyGoalWords;
  const dailyGoalCompleted = auth.user
    ? currentServerStats?.wordsLearnedToday ?? 0
    : store.currentProgress.dailyWordsByDate[todayKey]?.length ?? 0;
  const sessions = store.currentProgress.sessions;
  const currentStreak = currentServerStats?.streakDays ?? (auth.user ? 0 : getCurrentStreak(sessions.map((session) => session.date)));
  const bestStreak = currentServerStats?.bestStreakDays ?? (auth.user ? 0 : getBestStreak(sessions.map((session) => session.date)));
  const minutesToday = currentServerStats?.studyMinutesToday
    ?? (auth.user ? 0 : sessions.filter((session) => session.date === todayKey).reduce((sum, session) => sum + session.minutes, 0));
  const quizDoneToday = currentServerStats?.quizCompletedToday
    ?? (auth.user ? false : sessions.some((session) => session.date === todayKey && (session.activity === 'quiz' || session.activity === 'toeic')));
  const words = [...new Map([...(VOCABULARY_BY_LANGUAGE[language.code] ?? []), ...(store.currentProgress.savedEntries ?? [])].map(entry => [entry.id, entry])).values()];
  const learned = auth.user ? serverLearnedCount : store.currentProgress.learnedWordIds.length;
  const favorites = auth.user ? savedWords : words.filter(word => store.currentProgress.favoriteWordIds.includes(word.id)).map(word => ({ ...word, meaning: word.translation })).slice(0, 3);
  const goals = [
    { label: 'Học từ vựng mới', count: dailyGoalCompleted, target: dailyGoalWords },
    { label: 'Dành thời gian học', count: minutesToday, target: store.preferences.dailyGoalMinutes },
    { label: 'Hoàn thành một quiz', count: Number(quizDoneToday), target: 1 },
  ];
  const percent = Math.round(goals.reduce((sum, g) => sum + Math.min(1, g.count / g.target), 0) * 100 / goals.length);
  const date = new Intl.DateTimeFormat('vi-VN', {weekday:'long', day:'numeric', month:'long'}).format(now);
  const guestWord = words[(Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000)) % words.length];
  const featured = auth.user ? currentServerWord : guestWord && {
    wordId: guestWord.id, languageCode: language.code, word: guestWord.word, ipa: guestWord.pronunciation.ipa || guestWord.pronunciation.pinyin || '',
    partOfSpeech: guestWord.partOfSpeech, vietnamese: guestWord.translation, definition: guestWord.definition, exampleEn: guestWord.example, exampleVi: guestWord.exampleTranslation,
  };
  if (achievements) return <div className="studio"><section className="studio-hero"><div><Trophy size={26}/><h1>Thành tích của bạn</h1><p>Những cột mốc trên hành trình học {language.name.toLowerCase()}.</p></div><img src="/votoi-cat.png" alt="" /></section>
    <div className="achievement-grid">{[{title:'Từ đầu tiên',value:learned,goal:1},{title:'Bộ sưu tập từ',value:learned,goal:50},{title:'Một tuần chăm chỉ',value:bestStreak,goal:7}].map(b=><article key={b.title} className="studio-panel milestone"><Trophy/><h2>{b.title}</h2><progress value={Math.min(b.value,b.goal)} max={b.goal}/><p>{b.value >= b.goal ? 'Đã đạt' : `${b.value} / ${b.goal}`}</p></article>)}</div></div>;
  return <div className="studio">
    <section className="studio-hero"><div><span className="today-date"><CalendarDays size={14}/>{date}</span><h1>Hôm nay học gì nào? <span aria-hidden="true">✦</span></h1><p>Ôn vài từ mới, hoàn thành mục tiêu và giữ chuỗi học cùng VOTOI.</p></div><img src="/votoi-cat.png" alt="Mèo VOTOI bên chiếc máy tính tím" /></section>
    <div className="progress-layout">
      <section className="studio-panel"><div className="panel-title"><h2>Tiến độ học hôm nay</h2><CalendarDays size={19}/></div>
        <div className="goal-layout"><div className="goal-ring" style={{background: `conic-gradient(#8b65c7 ${percent}%, #eee4f8 0)`}}><div><strong>{percent}%</strong><small>mục tiêu</small></div></div>
        <ul className="task-list">{goals.map((g,i)=><li key={g.label}>{g.count >= g.target ? <Check className="done"/> : <Circle/>}<span>{g.label}</span><small>{g.count}/{g.target}{i===1?' phút':''}</small></li>)}</ul></div></section>
      <section className="studio-panel streak-panel"><div className="panel-title"><h2><Flame size={21}/> Chuỗi học</h2></div><strong>{currentStreak} <small>ngày</small></strong><Link to="/achievements"><Trophy size={19}/> Kỷ lục của bạn <b>{bestStreak} ngày</b><ArrowUpRight size={14}/></Link></section>
    </div>
    <div className="practice-grid">{[
      {label:'Từ vựng ôn tập',description:'Tra nghĩa và lưu từ mới',action:'Ôn tập ngay',to:'/vocabulary',icon:BookOpen},
      {label:'Flashcards',description:'Ghi nhớ qua thẻ học',action:'Lật thẻ',to:'/flashcards',icon:Layers},
      {label:'Làm quiz',description:'Thử sức với câu hỏi',action:'Bắt đầu',to:'/quizzes',icon:ListChecks},
    ].map(({label,description,action,to,icon:Icon})=><Link key={to} to={to} className="practice-card"><span className="practice-icon"><Icon size={31}/></span><div><h2>{label}</h2><p>{description}</p></div><span className="practice-action">{action}<ArrowUpRight size={15}/></span></Link>)}</div>
    <div className="studio-bottom"><div className="featured-word">{featured ? <WordOfDay {...featured}/> : <section className="studio-panel">{currentServerWordError || (serverWordLoading ? 'Đang tải…' : 'Chưa có từ cho ngôn ngữ này.')}</section>}</div>
    <section className="studio-panel saved-panel"><div className="panel-title"><h2><BookOpen size={19}/> Từ đã lưu</h2><Link to="/vocabulary?saved=1">Xem tất cả ↗</Link></div>{favorites.length ? <ul>{favorites.map(w=><li key={w.id}><strong>{w.word}</strong><span>{w.meaning}</span></li>)}</ul> : <div className="saved-empty"><Sparkles/><p>Lưu từ trong từ điển để ôn lại ở đây.</p><Link to="/dictionary">Mở từ điển →</Link></div>}</section></div>
  </div>;
}

type DashboardWordOfDay = ComponentProps<typeof WordOfDay> & {
  wordId: string;
  languageCode: string;
  meaningLanguageCode: string;
  exampleLanguageCode: string;
};

type DashboardStatistics = {
  wordsLearnedToday: number;
  todayDate: string;
  studyMinutesToday: number;
  quizCompletedToday: boolean;
  streakDays: number;
  bestStreakDays: number;
  weeklyActivity: { date: string; minutes: number }[];
};

function getCurrentStreak(dateKeys: string[]): number {
  const dates = new Set(dateKeys);
  const date = new Date();
  const key = () => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  if (!dates.has(key())) date.setDate(date.getDate() - 1);
  let count = 0;
  while (dates.has(key())) {
    count += 1;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

function getBestStreak(dateKeys: string[]): number {
  const sortedDates = [...new Set(dateKeys)].sort();
  let best = 0;
  let current = 0;
  let previous: Date | null = null;
  for (const dateKey of sortedDates) {
    const date = new Date(`${dateKey}T00:00:00`);
    const consecutive = previous !== null && date.getTime() - previous.getTime() === 24 * 60 * 60 * 1000;
    current = consecutive ? current + 1 : 1;
    best = Math.max(best, current);
    previous = date;
  }
  return best;
}
