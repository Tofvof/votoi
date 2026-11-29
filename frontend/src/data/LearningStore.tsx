import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { VocabularyEntry } from './languageContent';
import { getLearningLanguage, LEARNING_LANGUAGES } from './languages';
import { apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const STORAGE_KEY = 'votoi.learning-workspace.v1';

export interface StudySession {
  id: string;
  date: string;
  minutes: number;
  activity: 'vocabulary' | 'flashcards' | 'quiz' | 'toeic';
  score?: number;
}

export interface LanguageProgress {
  savedEntries?: VocabularyEntry[];
  learnedWordIds: string[];
  favoriteWordIds: string[];
  reviewCountByWord: Record<string, number>;
  sessions: StudySession[];
  quizScores: number[];
  toeicScores: number[];
  dailyWordsByDate: Record<string, string[]>;
}

export interface LearningPreferences {
  nativeLanguage: string;
  targetLanguage: string;
  learningLanguages: string[];
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  dailyGoalWords: number;
  dailyGoalMinutes: number;
  topics: string[];
  reminderEnabled: boolean;
  reminderTime: string;
  weeklyReport: boolean;
  achievementNotifications: boolean;
  emailNotifications: boolean;
  theme: 'dark' | 'light' | 'system';
  interfaceLanguage: string;
}

export interface LearnerProfile {
  name: string;
  username: string;
  email: string;
  avatar: string;
  createdAt: string;
}

interface LearningState {
  profile: LearnerProfile;
  preferences: LearningPreferences;
  progressByLanguage: Record<string, LanguageProgress>;
  sampleSnapshot: boolean;
}

interface LearningStoreValue extends LearningState {
  storageNotice: string | null;
  localProgressCount: number;
  localImportAvailable: boolean;
  activeLanguageName: string;
  currentProgress: LanguageProgress;
  selectTargetLanguage: (language: string) => Promise<boolean>;
  updateProfile: (changes: Partial<LearnerProfile>) => void;
  updatePreferences: (changes: Partial<LearningPreferences>) => void;
  rememberEntry: (entry: VocabularyEntry) => void;
  toggleFavorite: (wordId: string) => void;
  markWordLearned: (wordId: string) => void;
  recordSession: (activity: StudySession['activity'], minutes: number, score?: number, persisted?: boolean) => void;
  recordWordReview: (wordId: string, known: boolean, persisted?: boolean) => void;
  clearSampleSnapshot: () => void;
  importLocalProgress: () => Promise<void>;
  registerRemoteWordId: (language: string, wordId: string, vocabularyId: string, progress?: RemoteVocabularyProgress | null) => void;
}

const LearningStoreContext = createContext<LearningStoreValue | null>(null);

function createEmptyProgress(): LanguageProgress {
  return { learnedWordIds: [], favoriteWordIds: [], reviewCountByWord: {}, sessions: [], quizScores: [], toeicScores: [], dailyWordsByDate: {} };
}

function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function createInitialState(): LearningState {
  return {
    profile: {
      name: 'Khách',
      username: '',
      email: '',
      avatar: '',
      createdAt: localDateKey(),
    },
    preferences: {
      nativeLanguage: 'vi',
      targetLanguage: 'en',
      learningLanguages: ['en'],
      level: 'Beginner',
      dailyGoalWords: 10,
      dailyGoalMinutes: 20,
      topics: ['Business', 'Communication'],
      reminderEnabled: false,
      reminderTime: '19:00',
      weeklyReport: true,
      achievementNotifications: true,
      emailNotifications: false,
      theme: 'light',
      interfaceLanguage: 'en',
    },
    progressByLanguage: { en: createEmptyProgress() },
    sampleSnapshot: true,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readInitialState(): { state: LearningState; notice: string | null } {
  const initial = createInitialState();
  let saved: string | null;
  try { saved = window.localStorage.getItem(STORAGE_KEY); } catch { return { state: initial, notice: 'Trình duyệt đã tắt lưu trữ cục bộ.' }; }
  if (!saved) return { state: initial, notice: null };

  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return { state: initial, notice: 'Saved browser data could not be read. New changes will be saved from this session.' };
    }
    throw error;
  }
  if (!isRecord(value) || !isRecord(value.profile) || !isRecord(value.preferences)) {
    return { state: initial, notice: 'Saved browser data has an older format. New changes will be saved from this session.' };
  }

  const preferences = value.preferences as Partial<LearningPreferences>;
  const knownLanguageCodes = LEARNING_LANGUAGES.map(({ code }) => code);
  const targetLanguage = knownLanguageCodes.includes(preferences.targetLanguage ?? '') ? preferences.targetLanguage! : 'en';
  const learningLanguages = Array.isArray(preferences.learningLanguages)
    ? preferences.learningLanguages.filter((code): code is string => typeof code === 'string' && knownLanguageCodes.includes(code))
    : ['en'];
  const progressByLanguage = isRecord(value.progressByLanguage)
    ? value.progressByLanguage as Record<string, LanguageProgress>
    : { en: createEmptyProgress() };

  return {
    state: {
      profile: { ...initial.profile, ...value.profile } as LearnerProfile,
      preferences: { ...initial.preferences, ...preferences, targetLanguage, learningLanguages: Array.from(new Set(['en', ...learningLanguages])) },
      progressByLanguage: {
        en: createEmptyProgress(),
        ...Object.fromEntries(Object.entries(progressByLanguage).map(([code, progress]) => [
          code,
          { ...createEmptyProgress(), ...(isRecord(progress) ? progress : {}) },
        ])),
      },
      sampleSnapshot: value.sampleSnapshot !== false,
    },
    notice: null,
  };
}

type RemoteVocabularyProgress = {
  isLearned: boolean;
  isFavorite: boolean;
  reviewCount: number;
  lastReviewedAt: string | null;
};

export function LearningStoreProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [loaded] = useState(readInitialState);
  const [state, setState] = useState(loaded.state);
  const [storageNotice, setStorageNotice] = useState(loaded.notice);
  const [localImportAvailable, setLocalImportAvailable] = useState(
    Object.values(loaded.state.progressByLanguage).some((progress) =>
      progress.learnedWordIds.length > 0 || progress.favoriteWordIds.length > 0 || progress.sessions.length > 0
      || Object.values(progress.reviewCountByWord).some((count) => count > 0)),
  );
  const authenticatedUserId = auth.user?.id;
  const serverWordIds = useRef<Record<string, Record<string, string>>>({});
  const remoteProgressByWord = useRef<Record<string, Record<string, RemoteVocabularyProgress>>>({});
  const mappedUserId = useRef<string | null>(null);
  const wasAuthenticated = useRef(false);
  const skipLocalSave = useRef(false);
  if (auth.status === 'authenticated' && authenticatedUserId && mappedUserId.current !== authenticatedUserId) {
    mappedUserId.current = authenticatedUserId;
    serverWordIds.current = {};
    remoteProgressByWord.current = {};
  }
  const registerRemoteWordId = useCallback((language: string, wordId: string, vocabularyId: string, progress?: RemoteVocabularyProgress | null) => {
    serverWordIds.current[language] = {
      ...serverWordIds.current[language],
      [wordId]: vocabularyId,
    };
    if (!progress) return;
    remoteProgressByWord.current[language] = {
      ...remoteProgressByWord.current[language],
      [wordId]: progress,
    };
    setState((current) => {
      const currentProgress = current.progressByLanguage[language] ?? createEmptyProgress();
      const learnedWordIds = progress.isLearned
        ? Array.from(new Set([...currentProgress.learnedWordIds, wordId]))
        : currentProgress.learnedWordIds.filter((id) => id !== wordId);
      const favoriteWordIds = progress.isFavorite
        ? Array.from(new Set([...currentProgress.favoriteWordIds, wordId]))
        : currentProgress.favoriteWordIds.filter((id) => id !== wordId);
      const reviewCountByWord = { ...currentProgress.reviewCountByWord };
      if (progress.reviewCount) reviewCountByWord[wordId] = progress.reviewCount;
      else delete reviewCountByWord[wordId];
      const dailyWordsByDate = Object.fromEntries(Object.entries(currentProgress.dailyWordsByDate)
        .map(([date, ids]) => [date, ids.filter((id) => id !== wordId)])
        .filter(([, ids]) => (ids as string[]).length > 0)) as Record<string, string[]>;
      if (progress.isLearned && progress.lastReviewedAt) {
        const date = progress.lastReviewedAt.slice(0, 10);
        dailyWordsByDate[date] = Array.from(new Set([...(dailyWordsByDate[date] ?? []), wordId]));
      }
      return {
        ...current,
        progressByLanguage: {
          ...current.progressByLanguage,
          [language]: { ...currentProgress, learnedWordIds, favoriteWordIds, reviewCountByWord, dailyWordsByDate },
        },
      };
    });
  }, []);

  useEffect(() => {
    if (auth.status === 'anonymous' && wasAuthenticated.current) {
      skipLocalSave.current = true;
      wasAuthenticated.current = false;
      setState(readInitialState().state);
      setStorageNotice(null);
      return;
    }
    if (auth.status !== 'authenticated' || !authenticatedUserId) return undefined;
    wasAuthenticated.current = true;
    let active = true;
    const languageCode = state.preferences.targetLanguage;

    void (async () => {
      try {
        const accountResponse = await apiRequest<{ user: { id: string; email: string; createdAt: string; profile: { fullName: string; username: string | null; avatarUrl: string | null } | null; preferences: Record<string, unknown> | null; notificationPreferences: Record<string, unknown> | null; legacyImport: { importedAt: string } | null; languages: { languageCode: string; level: LearningPreferences['level'] }[] } }>('/users/me');
        const account = accountResponse.user;
        const preferences = account.preferences ?? {};
        let targetLanguage = String(preferences.activeLanguageCode ?? languageCode);
        const enrolled = account.languages;
        if (!enrolled.some((item) => item.languageCode === targetLanguage)) {
          targetLanguage = enrolled[0]?.languageCode ?? 'en';
          await apiRequest('/languages/mine', { method: 'POST', body: JSON.stringify({ languageCode: targetLanguage, activate: true }) });
          if (!enrolled.length) enrolled.push({languageCode: targetLanguage, level: 'Beginner'});

        }
        const sessionResponse = await apiRequest<{ sessions: { id: string; activity: string; startedAt: string; durationSec: number; score: number | null }[] }>(
          `/languages/${encodeURIComponent(targetLanguage)}/sessions?page=1&limit=50`,
        );
        if (!active) return;
        const activeEnrollment = enrolled.find((item) => item.languageCode === targetLanguage);
        const learnedWordIds: string[] = [];
        const favoriteWordIds: string[] = [];
        const reviewCountByWord: Record<string, number> = {};
        const dailyWordsByDate: Record<string, string[]> = {};
        for (const [wordId, progress] of Object.entries(remoteProgressByWord.current[targetLanguage] ?? {})) {
          if (progress.isLearned) learnedWordIds.push(wordId);
          if (progress.isFavorite) favoriteWordIds.push(wordId);
          if (progress.reviewCount) reviewCountByWord[wordId] = progress.reviewCount;
          if (progress.isLearned && progress.lastReviewedAt) {
            const date = progress.lastReviewedAt.slice(0, 10);
            dailyWordsByDate[date] = [...(dailyWordsByDate[date] ?? []), wordId];
          }
        }
        const sessions: StudySession[] = sessionResponse.sessions.map((session) => ({
          id: session.id,
          date: session.startedAt.slice(0, 10),
          minutes: Math.round(session.durationSec / 60),
          activity: session.activity === 'TOEIC' ? 'toeic' : session.activity === 'FLASHCARDS' ? 'flashcards' : session.activity === 'QUIZ' ? 'quiz' : 'vocabulary',
          ...(session.score === null ? {} : { score: session.score }),
        }));
        const notificationPreferences = account.notificationPreferences ?? {};
        setLocalImportAvailable(!account.legacyImport && Object.values(readInitialState().state.progressByLanguage).some(p => p.learnedWordIds.length || p.favoriteWordIds.length || p.sessions.length || Object.keys(p.reviewCountByWord).length));
        setState((current) => ({
          ...current,
          profile: {
            name: account.profile?.fullName ?? '',
            username: account.profile?.username ?? '',
            email: account.email,
            avatar: account.profile?.avatarUrl ?? '',
            createdAt: account.createdAt.slice(0, 10),
          },
          preferences: {
            ...current.preferences,
            nativeLanguage: String(preferences.nativeLanguageCode ?? current.preferences.nativeLanguage),
            targetLanguage,
            learningLanguages: enrolled.map((item) => item.languageCode),
            level: activeEnrollment?.level ?? current.preferences.level,
            dailyGoalWords: Number(preferences.dailyGoalWords ?? current.preferences.dailyGoalWords),
            dailyGoalMinutes: Number(preferences.dailyGoalMinutes ?? current.preferences.dailyGoalMinutes),
            topics: Array.isArray(preferences.topics) ? preferences.topics as string[] : current.preferences.topics,
            theme: preferences.theme === 'dark' || preferences.theme === 'light' || preferences.theme === 'system' ? preferences.theme : current.preferences.theme,
            interfaceLanguage: String(preferences.interfaceLanguageCode ?? current.preferences.interfaceLanguage),
            reminderEnabled: Boolean(notificationPreferences.learningReminders ?? current.preferences.reminderEnabled),
            reminderTime: String(notificationPreferences.reminderTime ?? current.preferences.reminderTime),
            weeklyReport: Boolean(notificationPreferences.weeklyReports ?? current.preferences.weeklyReport),
            achievementNotifications: Boolean(notificationPreferences.achievements ?? current.preferences.achievementNotifications),
            emailNotifications: Boolean(notificationPreferences.email ?? current.preferences.emailNotifications),
          },
          progressByLanguage: {
            ...current.progressByLanguage,
            [targetLanguage]: { learnedWordIds, favoriteWordIds, reviewCountByWord, sessions, quizScores: [], toeicScores: [], dailyWordsByDate },
          },
          sampleSnapshot: false,
        }));
        setStorageNotice(null);
      } catch (error) {
        if (active) setStorageNotice(`Cloud data could not be loaded: ${error instanceof Error ? error.message : 'unknown API error'}`);
      }
    })();

    return () => { active = false; };
  }, [auth.status, authenticatedUserId, state.preferences.targetLanguage]);

  useEffect(() => {
    if (auth.status === 'authenticated') return;
    if (skipLocalSave.current) {
      skipLocalSave.current = false;
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setStorageNotice(null);
    } catch (error) {
      if (error instanceof DOMException) {
        setStorageNotice('Browser storage is unavailable. Progress may not persist after closing this tab.');
        return;
      }
      throw error;
    }
  }, [auth.status, state]);

  const activeLanguageName = getLearningLanguage(state.preferences.targetLanguage).name;
  const currentProgress = state.progressByLanguage[state.preferences.targetLanguage] ?? createEmptyProgress();

  const value = useMemo<LearningStoreValue>(() => {
    const syncCloud = (operation: () => Promise<unknown>) => {
      if (auth.status !== 'authenticated') return;
      void operation()
        .then(() => setStorageNotice(null))
        .catch((error: unknown) => setStorageNotice(`Change was not synced to your account: ${error instanceof Error ? error.message : 'unknown API error'}`));
    };
    const syncWordProgress = (language: string, wordId: string, changes: { isLearned?: boolean; isFavorite?: boolean; reviewed?: boolean }) => {
      const vocabularyId = serverWordIds.current[language]?.[wordId];
      if (!vocabularyId) {
        setStorageNotice('This word is not available in the server vocabulary yet; its account progress was not changed.');
        return Promise.resolve();
      }
      return apiRequest(`/vocabulary/${vocabularyId}/progress?languageCode=${encodeURIComponent(language)}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      });
    };
    const updateProgress = (update: (progress: LanguageProgress) => LanguageProgress) => {
      setState((current) => {
        const code = current.preferences.targetLanguage;
        const currentProgressForLanguage = current.progressByLanguage[code] ?? createEmptyProgress();
        return {
          ...current,
          progressByLanguage: {
            ...current.progressByLanguage,
            [code]: update(currentProgressForLanguage),
          },
        };
      });
    };

    return {
      ...state,
      storageNotice,
      localProgressCount: Object.values((localImportAvailable ? readInitialState().state : loaded.state).progressByLanguage).reduce((total, progress) =>
        total + progress.learnedWordIds.length + progress.favoriteWordIds.length + progress.sessions.length
        + Object.values(progress.reviewCountByWord).reduce((sum, count) => sum + count, 0), 0),
      localImportAvailable,
      activeLanguageName,
      currentProgress,
      selectTargetLanguage: async (language) => {
        if (!LEARNING_LANGUAGES.some(({ code }) => code === language)) return false;
        if (auth.status === 'authenticated') {
          try {
            await apiRequest('/languages/mine', {
              method: 'POST',
              body: JSON.stringify({ languageCode: language, activate: true }),
            });
            setStorageNotice(null);
          } catch (error) {
            setStorageNotice(`Learning language was not changed: ${error instanceof Error ? error.message : 'unknown API error'}`);
            return false;
          }
        }
        setState((current) => ({
          ...current,
          preferences: {
            ...current.preferences,
            targetLanguage: language,
            learningLanguages: Array.from(new Set([...current.preferences.learningLanguages, language])),
          },
          progressByLanguage: {
            ...current.progressByLanguage,
            [language]: current.progressByLanguage[language] ?? createEmptyProgress(),
          },
        }));
        return true;
      },
      updateProfile: (changes) => {
        const safeChanges = { ...changes };
        if (auth.status === 'authenticated') {
          delete safeChanges.email;
          const profileChanges = {
            ...(changes.name === undefined ? {} : { fullName: changes.name }),
            ...(changes.username === undefined ? {} : { username: changes.username }),
            ...(changes.avatar === undefined ? {} : { avatarUrl: changes.avatar || null }),
          };
          if (Object.keys(profileChanges).length) syncCloud(() => apiRequest('/users/me/profile', {
            method: 'PATCH',
            body: JSON.stringify(profileChanges),
          }));
          if (changes.email !== undefined) setStorageNotice('Email changes require an email verification service and were not saved to the account.');
        }
        setState((current) => ({ ...current, profile: { ...current.profile, ...safeChanges } }));
      },
      updatePreferences: (changes) => {
        setState((current) => ({ ...current, preferences: { ...current.preferences, ...changes } }));
        if (auth.status === 'authenticated') {
          const notificationChanges = {
            ...(changes.reminderEnabled === undefined ? {} : { learningReminders: changes.reminderEnabled }),
            ...(changes.reminderTime === undefined ? {} : { reminderTime: changes.reminderTime }),
            ...(changes.weeklyReport === undefined ? {} : { weeklyReports: changes.weeklyReport }),
            ...(changes.achievementNotifications === undefined ? {} : { achievements: changes.achievementNotifications }),
            ...(changes.emailNotifications === undefined ? {} : { email: changes.emailNotifications }),
          };
          const preferenceChanges = {
            ...(changes.nativeLanguage === undefined ? {} : { nativeLanguageCode: changes.nativeLanguage }),
            ...(changes.dailyGoalWords === undefined ? {} : { dailyGoalWords: changes.dailyGoalWords }),
            ...(changes.dailyGoalMinutes === undefined ? {} : { dailyGoalMinutes: changes.dailyGoalMinutes }),
            ...(changes.theme === undefined ? {} : { theme: changes.theme }),
            ...(changes.topics === undefined ? {} : { topics: changes.topics }),
            ...(changes.interfaceLanguage === undefined ? {} : { interfaceLanguageCode: changes.interfaceLanguage }),
          };
          if (changes.level !== undefined) {
            syncCloud(() => apiRequest('/languages/mine', {
              method: 'POST',
              body: JSON.stringify({ languageCode: state.preferences.targetLanguage, level: changes.level }),
            }));
          }
          if (Object.keys(preferenceChanges).length) syncCloud(() => apiRequest('/users/me/preferences', {
            method: 'PATCH',
            body: JSON.stringify(preferenceChanges),
          }));
          if (Object.keys(notificationChanges).length) syncCloud(() => apiRequest('/notification-preferences', {
            method: 'PATCH',
            body: JSON.stringify(notificationChanges),
          }));
          if (changes.learningLanguages) syncCloud(async () => {
            for (const language of changes.learningLanguages ?? []) {
              if (!state.preferences.learningLanguages.includes(language)) {
                await apiRequest('/languages/mine', {
                  method: 'POST',
                  body: JSON.stringify({ languageCode: language, level: state.preferences.level, activate: false }),
                });
              }
            }
            for (const language of state.preferences.learningLanguages) {
              if (!changes.learningLanguages?.includes(language)) {
                await apiRequest(`/languages/mine/${encodeURIComponent(language)}`, { method: 'DELETE' });
              }
            }
          });
        }
      },
      rememberEntry: (entry) => {
        if (auth.status === 'authenticated') return;
        updateProgress(progress => ({ ...progress, savedEntries: [...(progress.savedEntries ?? []).filter(row => row.id !== entry.id), entry] }));
      },
      toggleFavorite: (wordId) => {
        const isFavorite = !currentProgress.favoriteWordIds.includes(wordId);
        updateProgress((progress) => ({
          ...progress,
          favoriteWordIds: isFavorite
            ? [...progress.favoriteWordIds, wordId]
            : progress.favoriteWordIds.filter((id) => id !== wordId),
        }));
        syncCloud(() => syncWordProgress(state.preferences.targetLanguage, wordId, { isFavorite }));
      },
      markWordLearned: (wordId) => {
        syncCloud(() => syncWordProgress(state.preferences.targetLanguage, wordId, { isLearned: true }));
        updateProgress((progress) => {
          const today = localDateKey();
          return {
            ...progress,
            learnedWordIds: Array.from(new Set([...progress.learnedWordIds, wordId])),
            dailyWordsByDate: {
              ...progress.dailyWordsByDate,
              [today]: Array.from(new Set([...(progress.dailyWordsByDate[today] ?? []), wordId])),
            },
          };
        });
      },
      recordSession: (activity, minutes, score, persisted) => {
        const languageCode = state.preferences.targetLanguage;
        const durationMinutes = Math.max(1, Math.round(minutes));
        if (!persisted) syncCloud(() => apiRequest(`/languages/${encodeURIComponent(languageCode)}/sessions`, {
          method: 'POST',
          body: JSON.stringify({
            activity: activity === 'toeic' ? 'TOEIC' : activity === 'flashcards' ? 'FLASHCARDS' : activity === 'quiz' ? 'QUIZ' : 'VOCABULARY',
            startedAt: new Date(Date.now() - durationMinutes * 60000).toISOString(),
            endedAt: new Date().toISOString(),
            durationSec: durationMinutes * 60,
            score,
          }),
        }));
        updateProgress((progress) => {
        const session: StudySession = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          date: localDateKey(),
          minutes: Math.max(1, Math.round(minutes)),
          activity,
          ...(score === undefined ? {} : { score }),
        };
        return {
          ...progress,
          sessions: [session, ...progress.sessions],
          quizScores: score === undefined || activity === 'toeic' ? progress.quizScores : [...progress.quizScores, score],
          toeicScores: score === undefined || activity !== 'toeic' ? progress.toeicScores : [...progress.toeicScores, score],
        };
      });
      },
      recordWordReview: (wordId, known, persisted) => {
        const languageCode = state.preferences.targetLanguage;
        if (!persisted) syncCloud(() => syncWordProgress(languageCode, wordId, { isLearned: known, reviewed: true }));
        updateProgress((progress) => {
        const today = localDateKey();
        return {
          ...progress,
          reviewCountByWord: {
            ...progress.reviewCountByWord,
            [wordId]: (progress.reviewCountByWord[wordId] ?? 0) + 1,
          },
          learnedWordIds: known
            ? Array.from(new Set([...progress.learnedWordIds, wordId]))
            : progress.learnedWordIds.filter((id) => id !== wordId),
          dailyWordsByDate: known ? {
            ...progress.dailyWordsByDate,
            [today]: Array.from(new Set([...(progress.dailyWordsByDate[today] ?? []), wordId])),
          } : progress.dailyWordsByDate,
        };
      });
      },
      importLocalProgress: async () => {
        if (auth.status !== 'authenticated') throw new Error('Sign in before importing browser progress');
        const browserState = readInitialState().state;
        const languages = Object.entries(browserState.progressByLanguage)
          .filter(([code]) => LEARNING_LANGUAGES.some(language => language.code === code))
          .filter(([, progress]) => progress.learnedWordIds.length || progress.favoriteWordIds.length || progress.sessions.length || Object.keys(progress.reviewCountByWord).length)
          .map(([languageCode, progress]) => ({
            languageCode,
            level: browserState.preferences.level,
            learnedWordIds: progress.learnedWordIds.map(id => progress.savedEntries?.find(entry => entry.id === id)?.word ?? id),
            favoriteWordIds: progress.favoriteWordIds.map(id => progress.savedEntries?.find(entry => entry.id === id)?.word ?? id),
            reviewCountByWord: Object.fromEntries(Object.entries(progress.reviewCountByWord).map(([id, count]) => [progress.savedEntries?.find(entry => entry.id === id)?.word ?? id, count])),
            sessions: progress.sessions.map((session) => ({
              date: session.date,
              minutes: session.minutes,
              activity: session.activity,
              score: session.score,
            })),
          }));
        await apiRequest('/users/me/import-local', {
          method: 'POST',
          body: JSON.stringify({ languages }),
        });
        setLocalImportAvailable(false);
        setStorageNotice('Browser progress was imported into your account. The sample dashboard snapshot was not included.');
      },
      registerRemoteWordId,
      clearSampleSnapshot: () => setState((current) => ({ ...current, sampleSnapshot: false })),
    };
  }, [auth.status, state, storageNotice, activeLanguageName, currentProgress, loaded.state, localImportAvailable, registerRemoteWordId]);

  return <LearningStoreContext.Provider value={value}>{children}</LearningStoreContext.Provider>;
}

export function useLearningStore(): LearningStoreValue {
  const store = useContext(LearningStoreContext);
  if (!store) throw new Error('useLearningStore must be used inside LearningStoreProvider');
  return store;
}

