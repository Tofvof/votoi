import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bookmark, Check, Pencil, Search, Trash2, Volume2 } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import LanguageContentNotice from '../components/LanguageContentNotice';
import { useLearningStore } from '../data/LearningStore';
import { VOCABULARY_BY_LANGUAGE } from '../data/languageContent';
import type {
  VocabularyEntry,
  VocabularyLevel,
  VocabularySense,
  VocabularyCefrClassification,
  VocabularySenseCefrClassification,
  VocabularyDomainClassification,
  VocabularyExamTag,
} from '../data/languageContent';
import { getLearningLanguage } from '../data/languages';
import PageHeader from '../components/ui/PageHeader';
import { FormField, SelectInput, TextInput } from '../components/ui/FormField';
import Button from '../components/ui/Button';
import Dialog from '../components/ui/Dialog';
import EmptyState from '../components/ui/EmptyState';
import LoadingState from '../components/ui/LoadingState';
import StatusMessage from '../components/ui/StatusMessage';

export default function VocabularyPage({ dictionary = false }: { dictionary?: boolean }) {
  const [searchParams] = useSearchParams();
  const searchParam = searchParams.get('search') ?? '';
  const store = useLearningStore();
  const registerRemoteWordId = store.registerRemoteWordId;
  const auth = useAuth();
  const language = getLearningLanguage(store.preferences.targetLanguage);
  const staticWords = useMemo(() => VOCABULARY_BY_LANGUAGE[language.code] ?? [], [language.code]);
  const [serverWords, setServerWords] = useState<VocabularyEntry[]>([]);
  const [serverTotal, setServerTotal] = useState(0);
  const [serverCategories, setServerCategories] = useState<string[]>([]);
  const [serverDomains, setServerDomains] = useState<DomainOption[]>([]);
  const [serverExamTags, setServerExamTags] = useState<ExamTagOption[]>([]);
  const [serverPage, setServerPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [addError, setAddError] = useState('');
  const [newWord, setNewWord] = useState('');
  const [newPartOfSpeech, setNewPartOfSpeech] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newDefinition, setNewDefinition] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newLevel, setNewLevel] = useState<VocabularyLevel>(store.preferences.level);
  const [newPronunciation, setNewPronunciation] = useState('');
  const [pronunciationScheme, setPronunciationScheme] = useState(language.code === 'en' ? 'IPA' : 'PINYIN');
  const [newExample, setNewExample] = useState('');
  const [newExampleTranslation, setNewExampleTranslation] = useState('');
  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [savingWord, setSavingWord] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState<VocabularyEntry | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const remote = Boolean(auth.user || dictionary);
  const words = useMemo(() => remote ? serverWords : [...new Map([...staticWords, ...(store.currentProgress.savedEntries ?? [])].map(entry => [entry.id, entry])).values()], [remote, serverWords, staticWords, store.currentProgress.savedEntries]);
  const [query, setQuery] = useState(searchParam);
  const [category, setCategory] = useState('All categories');
  const [level, setLevel] = useState('All levels');
  const [status, setStatus] = useState(searchParams.has('saved') ? 'Favorites' : 'All words');
  const [cefrLevel, setCefrLevel] = useState('');
  const [domainSlug, setDomainSlug] = useState('');
  const [subdomainSlug, setSubdomainSlug] = useState('');
  const [examTagSlug, setExamTagSlug] = useState('');
  const [originalItem, setOriginalItem] = useState<ApiVocabularyItem | null>(null);
  const [rawItems, setRawItems] = useState<ApiVocabularyItem[]>([]);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);

  useEffect(() => { setQuery(searchParam); setServerPage(1); }, [searchParam]);
  useEffect(() => setStatus(searchParams.has('saved') ? 'Favorites' : 'All words'), [searchParams]);
  useEffect(() => { setServerPage(1); setEditingWordId(null); setSelectedWordId(null); setPronunciationScheme(language.code === 'en' ? 'IPA' : 'PINYIN'); }, [language.code]);

  useEffect(() => {
    if (!auth.user && !dictionary) {
      setServerWords([]);
      setServerTotal(staticWords.length);
      setServerDomains([]);
      setServerExamTags([]);
      setLoadError('');
      return undefined;
    }
    let active = true;
    setLoading(true);
    setLoadError('');
    const params = new URLSearchParams({
      languageCode: language.code,
      page: String(serverPage),
      limit: '100',
    });
    if (query.trim()) params.set('search', query.trim());
    if (category !== 'All categories') params.set('category', category);
    if (level !== 'All levels') params.set('level', level);
    if (cefrLevel) params.set('cefrLevel', cefrLevel);
    if (domainSlug) params.set('domain', domainSlug);
    if (subdomainSlug) params.set('subdomain', subdomainSlug);
    if (examTagSlug) params.set('examTag', examTagSlug);
    if (status === 'Learned') params.set('status', 'learned');
    if (status === 'To learn') params.set('status', 'unlearned');
    if (status === 'Favorites') params.set('favorite', 'true');
    const controller = new AbortController();
    const timer = window.setTimeout(() => { void apiRequest<{
      items: ApiVocabularyItem[];
      total: number;
      categories: string[];
      domains: DomainOption[];
      examTags: ExamTagOption[];
    }>(`${dictionary && !auth.user ? "/dictionary" : "/vocabulary"}?${params.toString()}`, { signal: controller.signal })
      .then(({ items, total, categories: availableCategories, domains: availableDomains, examTags: availableExamTags }) => {
        if (!active) return;
        const mapped = items.map((item) => mapApiVocabulary(item, language.code));
        setRawItems(items);
        setServerWords(mapped);
        setServerTotal(total);
        setServerCategories(availableCategories);
        setServerDomains(availableDomains);
        setServerExamTags(availableExamTags);
        for (const [index, item] of items.entries()) {
          if (auth.user) registerRemoteWordId(language.code, mapped[index].id, item.id, item.progress);
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof ApiError ? error.message : 'Vocabulary could not be loaded from your account.');
      })
      .finally(() => { if (active) setLoading(false); });
    }, query ? 180 : 0);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [auth.user, dictionary, category, cefrLevel, domainSlug, examTagSlug, language.code, level, query, registerRemoteWordId, serverPage, staticWords.length, status, subdomainSlug]);

  const categories = ['All categories', ...Array.from(new Set([
    ...(auth.user ? serverCategories : []),
    ...words.map((word) => word.category),
  ]))];
  const domains = serverDomains.filter(({ parentSlug }) => parentSlug === null);
  const subdomains = serverDomains.filter(({ parentSlug }) => parentSlug !== null && (!domainSlug || parentSlug === domainSlug));
  const filteredWords = useMemo(() => words.filter((word) => {
    if (remote) return true;
    const searchableText = `${Object.values(word.pronunciation).join(' ')} ${word.word} ${word.translation} ${word.definition} ${word.senses?.map((sense) => sense.translation).join(' ') ?? ''}`;
    const matchesText = searchableText.toLowerCase().includes(query.trim().toLowerCase());
    const matchesCategory = category === 'All categories' || word.category === category;
    const matchesLevel = level === 'All levels' || word.level === level;
    const matchesCefr = !cefrLevel || Boolean(word.cefrClassifications?.some((classification) =>
      classification.cefrLevel === cefrLevel && classification.classificationStatus !== 'UNCLASSIFIED'));
    const senseDomains = word.senses?.flatMap((sense) => sense.domainClassifications ?? []) ?? [];
    const matchesDomain = !domainSlug || senseDomains.some((domain) =>
      domain.slug === domainSlug || domain.parentSlug === domainSlug);
    const matchesSubdomain = !subdomainSlug || senseDomains.some((domain) => domain.slug === subdomainSlug);
    const matchesExamTag = !examTagSlug || Boolean(word.examTags?.some((tag) => tag.slug === examTagSlug));
    const isLearned = store.currentProgress.learnedWordIds.includes(word.id);
    const isFavorite = store.currentProgress.favoriteWordIds.includes(word.id);
    const matchesStatus = status === 'All words' || (status === 'Learned' ? isLearned : status === 'Favorites' ? isFavorite : !isLearned);
    return matchesText && matchesCategory && matchesLevel && matchesCefr && matchesDomain && matchesSubdomain && matchesExamTag && matchesStatus;
  }), [remote, category, cefrLevel, domainSlug, examTagSlug, level, query, status, store.currentProgress.favoriteWordIds, store.currentProgress.learnedWordIds, subdomainSlug, words]);

  if (!remote && words.length === 0) return <LanguageContentNotice languageCode={language.code} />;

  const selectedWord = words.find((word) => word.id === selectedWordId) ?? null;

  const resetEditor = () => {
    setEditingWordId(null);
    setNewWord('');
    setNewPartOfSpeech('');
    setNewMeaning('');
    setNewDefinition('');
    setNewCategory('');
    setNewLevel(store.preferences.level);
    setNewPronunciation('');
    setPronunciationScheme(language.code === 'en' ? 'IPA' : 'PINYIN');
    setNewExample('');
    setNewExampleTranslation('');
  };

  const beginEditing = (word: VocabularyEntry) => {
    if (!word.serverId || !word.canEdit) return;
    setOriginalItem(rawItems.find(item => item.id === word.serverId) ?? null);
    const first = rawItems.find(item => item.id === word.serverId)?.pronunciations[0];
    const pronunciation = first ? [first.scheme, first.value] : undefined;
    setEditingWordId(word.serverId);
    setNewWord(word.word);
    setNewPartOfSpeech(word.partOfSpeech);
    setNewMeaning(word.translation);
    setNewDefinition(word.definition);
    setNewCategory(word.category);
    setNewLevel(word.level ?? store.preferences.level);
    setPronunciationScheme(pronunciation?.[0].toUpperCase() ?? (language.code === 'en' ? 'IPA' : 'PINYIN'));
    setNewPronunciation(pronunciation?.[1] ?? '');
    setNewExample(word.example);
    setNewExampleTranslation(word.exampleTranslation);
    setAddError('');
    setSelectedWordId(word.id);
  };

  const saveWord = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAddError('');
    setSavingWord(true);
    const fields = {
      word: newWord,
      partOfSpeech: newPartOfSpeech || null,
      meaning: newMeaning,
      meaningLanguageCode: store.preferences.nativeLanguage,
      definition: newDefinition || null,
      category: newCategory || null,
      level: newLevel,
      pronunciations: newPronunciation ? [{ scheme: pronunciationScheme, value: newPronunciation }] : [],
      examples: newExample
        ? [{ sentence: newExample, translation: newExampleTranslation || null, translationLanguageCode: store.preferences.nativeLanguage }]
        : [],
    };
    const original = editingWordId ? originalItem : null;
    if (original) {
      const firstPronunciation = original.pronunciations[0];
      fields.pronunciations = original.pronunciations.filter(p => p !== firstPronunciation).concat(fields.pronunciations);
      fields.examples = [...fields.examples, ...original.examples.slice(1)] as typeof fields.examples;
    }
    const patch = original ? {
      ...fields,
      meaningLanguageCode: original.meaningLanguageCode,
      level: original.level === null && newLevel === store.preferences.level ? null : fields.level,
      examples: original.examples[0]?.sentence === newExample && (original.examples[0]?.translation ?? '') === newExampleTranslation ? undefined : fields.examples,
    } : fields;
    const request = editingWordId
      ? apiRequest<{ item: ApiVocabularyItem }>(`/vocabulary/${encodeURIComponent(editingWordId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      : apiRequest<{ item: ApiVocabularyItem }>('/vocabulary', {
        method: 'POST',
        body: JSON.stringify({ languageCode: language.code, ...fields }),
      });

    void request
      .then(({ item }) => {
        setRawItems(entries => [...entries.filter(row => row.id !== item.id), item]);
        const mapped = mapApiVocabulary(item, language.code);
        if (editingWordId) {
          const current = serverWords.find((entry) => entry.serverId === editingWordId);
          setServerWords((entries) => entries.map((entry) => entry.serverId === editingWordId ? { ...mapped, id: entry.id } : entry));
          setSelectedWordId(current?.id ?? mapped.id);
        } else {
          setServerWords((entries) => [...entries.filter((entry) => entry.serverId !== item.id), mapped]);
          setServerTotal((total) => total + 1);
          setSelectedWordId(mapped.id);
        }
        registerRemoteWordId(language.code, mapped.id, item.id);
        resetEditor();
      })
      .catch((error: unknown) => setAddError(error instanceof ApiError ? error.message : 'The vocabulary item could not be saved.'))
      .finally(() => setSavingWord(false));
  };

  const deleteWord = () => {
    if (!deleteCandidate?.serverId || !deleteCandidate.canEdit) return;
    setDeleteError('');
    void apiRequest<void>(`/vocabulary/${encodeURIComponent(deleteCandidate.serverId)}`, { method: 'DELETE' })
      .then(() => {
        setServerWords((entries) => entries.filter((entry) => entry.serverId !== deleteCandidate.serverId));
        setServerTotal((total) => Math.max(0, total - 1));
        if (selectedWordId === deleteCandidate.id) setSelectedWordId(null);
        setDeleteCandidate(null);
      })
      .catch((error: unknown) => setDeleteError(error instanceof ApiError ? error.message : 'The vocabulary item could not be deleted.'));
  };

  return (
    <div className="votoi-page dictionary-workspace">
      <PageHeader
        eyebrow={language.name}
        title={dictionary ? "Từ điển" : "Từ vựng"}
        description={dictionary ? 'Tra nghĩa tiếng Việt, phiên âm và các cách dùng của một từ.' : 'Lưu những từ muốn ôn và đánh dấu từ đã thuộc.'}
        actions={<div className="flex gap-2 text-xs">
          <span className="votoi-badge">{remote ? serverTotal : words.length} từ</span>
          <span className="votoi-badge border-emerald-100 bg-emerald-50 text-emerald-700">
            {store.currentProgress.learnedWordIds.length} đã thuộc
          </span>
        </div>}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 space-y-4">
          {auth.user && <details open={Boolean(editingWordId)} className="votoi-card p-4">
            <summary className="cursor-pointer text-sm font-semibold text-blue-700">{editingWordId ? 'Sửa từ cá nhân' : 'Thêm từ cá nhân'}</summary>
            <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={saveWord}>
              <InputField label="Từ"><TextInput required maxLength={200} value={newWord} onChange={(event) => setNewWord(event.target.value)} /></InputField>
              <InputField label="Nghĩa tiếng Việt"><TextInput required maxLength={2000} value={newMeaning} onChange={(event) => setNewMeaning(event.target.value)} /></InputField>
              <InputField label="Từ loại"><TextInput maxLength={50} value={newPartOfSpeech} onChange={(event) => setNewPartOfSpeech(event.target.value)} /></InputField>
              <InputField label="Định nghĩa"><TextInput maxLength={4000} value={newDefinition} onChange={(event) => setNewDefinition(event.target.value)} /></InputField>
              <InputField label="Chủ đề"><TextInput maxLength={100} value={newCategory} onChange={(event) => setNewCategory(event.target.value)} /></InputField>
              <InputField label="Trình độ">
                <SelectInput value={newLevel} onChange={(event) => { if (isSkillLevel(event.target.value)) setNewLevel(event.target.value); }}>
                  {['Beginner', 'Intermediate', 'Advanced'].map((item) => <option key={item} value={item}>{filterNames[item] ?? item}</option>)}
                </SelectInput>
              </InputField>
              <InputField label="Phiên âm">
                <div className="flex gap-2">
                  <SelectInput aria-label="Pronunciation system" value={pronunciationScheme} onChange={(event) => setPronunciationScheme(event.target.value)} className="w-auto px-2 text-xs">
                    {(language.code === 'en' ? ['IPA'] : ['PINYIN']).map((scheme) => <option key={scheme}>{scheme}</option>)}
                  </SelectInput>
                  <TextInput maxLength={200} value={newPronunciation} onChange={(event) => setNewPronunciation(event.target.value)} className="min-w-0 flex-1" />
                </div>
              </InputField>
              <InputField label="Câu ví dụ"><TextInput maxLength={2000} value={newExample} onChange={(event) => setNewExample(event.target.value)} /></InputField>
              <InputField label="Bản dịch ví dụ"><TextInput maxLength={2000} value={newExampleTranslation} onChange={(event) => setNewExampleTranslation(event.target.value)} /></InputField>
              {addError && <StatusMessage tone="error" className="sm:col-span-2">{addError}</StatusMessage>}
              <div className="flex items-center gap-2 sm:col-span-2">
                <Button type="submit" loading={savingWord} disabled={savingWord} className="w-fit text-xs">
                  {savingWord ? 'Đang lưu…' : editingWordId ? 'Lưu thay đổi' : 'Lưu từ'}
                </Button>
                {editingWordId && <Button type="button" variant="secondary" onClick={resetEditor} className="text-xs">Hủy</Button>}
              </div>
            </form>
          </details>}
          {loadError && <StatusMessage tone="error">{loadError}</StatusMessage>}
          <div className="dictionary-search">
            <label className="relative block w-full">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setServerPage(1); }}
                placeholder="Tìm từ, nghĩa hoặc phiên âm…"
                aria-label="Search vocabulary"
                className="votoi-input py-2.5 pl-9 pr-3"
              />
            </label>
            {(!dictionary || auth.user) && <details className="dictionary-filters"><summary>Bộ lọc từ vựng</summary><div className="grid gap-2 sm:grid-cols-2">
            <SelectInput aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); setServerPage(1); }} className="w-full">
              {categories.map((item) => <option key={item} value={item}>{filterNames[item] ?? item}</option>)}
            </SelectInput>
            <SelectInput aria-label="Filter by difficulty" value={level} onChange={(event) => { setLevel(event.target.value); setServerPage(1); }} className="w-full">
              {['All levels', 'Beginner', 'Intermediate', 'Advanced'].map((item) => <option key={item} value={item}>{filterNames[item] ?? item}</option>)}
            </SelectInput>
            <SelectInput aria-label="Filter by learning status" value={status} onChange={(event) => { setStatus(event.target.value); setServerPage(1); }} className="w-full">
              {['All words', 'Learned', 'To learn', 'Favorites'].map((item) => <option key={item} value={item}>{filterNames[item] ?? item}</option>)}
            </SelectInput>
            {auth.user && <>
              <SelectInput aria-label="Filter by CEFR level" value={cefrLevel} onChange={(event) => { setCefrLevel(event.target.value); setServerPage(1); }}>
                <option value="">Mọi bậc CEFR</option>
                {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((item) => <option key={item} value={item}>{item}</option>)}
              </SelectInput>
              <SelectInput aria-label="Filter by professional domain" value={domainSlug} onChange={(event) => { setDomainSlug(event.target.value); setSubdomainSlug(''); setServerPage(1); }}>
                <option value="">Mọi lĩnh vực</option>
                {domains.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </SelectInput>
              <SelectInput aria-label="Filter by professional subdomain" value={subdomainSlug} onChange={(event) => { setSubdomainSlug(event.target.value); setServerPage(1); }}>
                <option value="">Mọi chủ đề</option>
                {subdomains.map((item) => {
                  const parentName = serverDomains.find((domain) => domain.slug === item.parentSlug)?.name;
                  return <option key={item.slug} value={item.slug}>{parentName ? `${parentName} · ` : ''}{item.name}</option>;
                })}
              </SelectInput>
              <SelectInput aria-label="Filter by exam or learning tag" value={examTagSlug} onChange={(event) => { setExamTagSlug(event.target.value); setServerPage(1); }}>
                <option value="">Mọi nhãn học tập</option>
                {serverExamTags.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </SelectInput>
            </>}
            </div></details>}
          </div>

          {loading ? <LoadingState label="Đang tải từ vựng…" /> : filteredWords.length ? (
            <div className="votoi-card overflow-hidden p-0">
              {filteredWords.map((word) => {
                const isLearned = store.currentProgress.learnedWordIds.includes(word.id);
                const isFavorite = store.currentProgress.favoriteWordIds.includes(word.id);
                return (
                  <article key={word.id} className="flex items-center gap-3 border-b border-border p-4 last:border-0 sm:gap-4 sm:px-5">
                    <button type="button" onClick={() => { setSelectedWordId(word.id); if (window.matchMedia?.('(max-width: 1023px)').matches) requestAnimationFrame(() => document.querySelector('.word-detail')?.scrollIntoView({ block: 'start' })); }} className="min-w-0 flex-1 text-left">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold text-slate-900">{word.word}</span>
                        <span className="text-xs text-slate-500">{formatPronunciation(word.pronunciation)}</span>
                        <span className="text-[10px] capitalize text-slate-600">{word.partOfSpeech}</span>
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-600">{word.translation}</p>
                    </button>
                    <span className="hidden rounded-full border border-border px-2.5 py-1 text-[10px] text-slate-600 sm:inline">{word.category}</span>
                    <button type="button" onClick={() => { if (!auth.user && dictionary) store.rememberEntry(word); store.toggleFavorite(word.id); }} aria-label={isFavorite ? `Remove ${word.word} from favorites` : `Add ${word.word} to favorites`} className={`rounded-lg p-2 transition ${isFavorite ? 'text-blue-700' : 'text-slate-500 hover:bg-blue-50 hover:text-blue-700'}`}>
                      <Bookmark size={16} fill={isFavorite ? 'currentColor' : 'none'} />
                    </button>
                    <button type="button" onClick={() => { if (!auth.user && dictionary) store.rememberEntry(word); store.markWordLearned(word.id); }} aria-label={isLearned ? `${word.word} learned` : `Mark ${word.word} as learned`} className={`rounded-lg p-2 transition ${isLearned ? 'text-emerald-700' : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-700'}`}>
                      <Check size={16} />
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title={!dictionary && auth.user && words.length === 0 ? 'Chưa lưu từ nào trong ngôn ngữ này' : 'Chưa tìm thấy từ phù hợp'}
              description={!dictionary && auth.user && words.length === 0 ? 'Thử tìm từ khác hoặc thêm từ cá nhân.' : 'Thử từ khóa khác hoặc thay đổi bộ lọc.'}
            />
          )}
          {remote && serverTotal > 100 && (
            <nav aria-label="Vocabulary pages" className="flex items-center justify-between rounded-xl border border-border bg-white px-4 py-3">
              <p className="text-xs text-slate-500">Hiển thị {(serverPage - 1) * 100 + 1}–{Math.min(serverPage * 100, serverTotal)} trong {serverTotal}</p>
              <div className="flex gap-2">
                <button type="button" disabled={serverPage === 1} onClick={() => setServerPage((page) => page - 1)} className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">Trước</button>
                <button type="button" disabled={serverPage * 100 >= serverTotal} onClick={() => setServerPage((page) => page + 1)} className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">Sau</button>
              </div>
            </nav>
          )}
        </section>

        <aside className="votoi-card word-detail min-h-56 p-5">
          {selectedWord ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">{selectedWord.category}</p>
                  <h2 className="mt-2 break-words text-2xl font-bold text-slate-900">{selectedWord.word}</h2>
                  <p className="mt-1 text-sm text-slate-500">{formatPronunciation(selectedWord.pronunciation)} · {selectedWord.partOfSpeech}</p>
                  {selectedWord.pronunciation.traditional && <p className="text-sm text-slate-500">Phồn thể · {selectedWord.pronunciation.traditional}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {selectedWord.canEdit && <>
                    <button type="button" aria-label={`Edit ${selectedWord.word}`} onClick={() => beginEditing(selectedWord)} className="rounded-xl border border-border p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900">
                      <Pencil size={16} />
                    </button>
                    <button type="button" aria-label={`Delete ${selectedWord.word}`} onClick={() => { setDeleteError(''); setDeleteCandidate(selectedWord); }} className="rounded-xl border border-border p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700">
                      <Trash2 size={16} />
                    </button>
                  </>}
                  <button type="button" aria-label={`Listen to ${selectedWord.word}`} onClick={() => {
                    if ('speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                      const utterance = new SpeechSynthesisUtterance(selectedWord.word);
                      utterance.lang = language.code;
                      window.speechSynthesis.speak(utterance);
                    }
                  }} className="rounded-xl border border-border p-2 text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"><Volume2 size={17} /></button>
                </div>
              </div>
              {selectedWord.senses?.length ? (
                <div className="mt-4 space-y-2">
                  {selectedWord.senses.map((sense, index) => (
                    <div key={`${sense.partOfSpeech}-${index}`} className="text-sm">
                      <p className="font-medium text-blue-800">{sense.partOfSpeech && <span className="mr-2 text-xs capitalize text-slate-500">{sense.partOfSpeech}</span>}{sense.translation}</p>
                      {sense.englishGloss && <p className="mt-1 text-xs leading-5 text-slate-600">{sense.englishGloss}</p>}
                      {sense.cefrClassification?.cefrLevel && (
                        <span className="mt-1 inline-block rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] text-blue-800">
                          {sense.cefrClassification.cefrLevel} · {sense.cefrClassification.classificationStatus.toLowerCase()}
                        </span>
                      )}
                      {sense.domainClassifications?.length ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {sense.domainClassifications.map((domain) => (
                            <span
                              key={domain.slug}
                              title={`${domain.sourceName}; ${domain.classificationStatus.toLowerCase()}${domain.confidence === null ? '' : ` · heuristic score ${domain.confidence}`}`}
                              className="rounded-full border border-border bg-surface-soft px-2 py-0.5 text-[10px] text-slate-600"
                            >
                              {domain.parentName ? `${domain.parentName} · ` : ''}{domain.name} · {domain.classificationStatus.toLowerCase()}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm font-medium text-blue-800">{selectedWord.translation}</p>
              )}
              {selectedWord.cefrClassifications?.some(({ cefrLevel }) => cefrLevel) && (
                <div className="mt-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">CEFR theo từ và từ loại</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {selectedWord.cefrClassifications.filter(({ cefrLevel }) => cefrLevel).map((classification) => (
                      <span key={classification.partOfSpeech} title={classification.sourceName ?? undefined} className="rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] text-blue-800">
                        {classification.partOfSpeech} · {classification.cefrLevel} · {classification.classificationStatus.toLowerCase()}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {selectedWord.examTags?.length ? (
                <div className="mt-3 flex flex-wrap gap-1">
                  {selectedWord.examTags.map((tag) => (
                    <span key={tag.slug} title={tag.sourceNames.join('; ')} className="rounded-full border border-border px-2 py-0.5 text-[10px] text-slate-600">
                      {tag.name}{tag.slug === 'toeic' ? ' list membership' : ''}
                    </span>
                  ))}
                </div>
              ) : null}
              {selectedWord.definition && <p className="mt-2 text-sm leading-6 text-slate-600">{selectedWord.definition}</p>}
              {selectedWord.example && (
                <div className="mt-4 rounded-xl border border-border bg-surface-soft p-4">
                  <p className="text-xs leading-5 text-slate-700">“{selectedWord.example}”</p>
                  {selectedWord.exampleTranslation && <p className="mt-2 border-t border-border pt-2 text-xs leading-5 text-slate-600">{selectedWord.exampleTranslation}</p>}
                </div>
              )}
            </>
          ) : (
            <div className="flex h-full min-h-48 flex-col justify-center">
              <p className="text-sm font-semibold text-slate-900">Chi tiết từ</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">Chọn một từ trong danh sách để xem nghĩa, phiên âm và ví dụ.</p>
            </div>
          )}
        </aside>
      </div>
      <Dialog
        open={Boolean(deleteCandidate)}
        alert
        title={`Xóa “${deleteCandidate?.word ?? 'word'}”?`}
        description="Từ cá nhân, các thẻ liên kết và lịch sử ôn tập của từ này sẽ bị xóa."
        onClose={() => setDeleteCandidate(null)}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setDeleteCandidate(null)}>Hủy</Button>
          <Button type="button" variant="danger" onClick={deleteWord}>Xóa từ</Button>
        </>}
      >
        {deleteError && <StatusMessage tone="error">{deleteError}</StatusMessage>}
      </Dialog>
    </div>
  );
}

interface ApiVocabularyItem {
  meaningLanguageCode: string;
  id: string;
  canEdit: boolean;
  progress: { isLearned: boolean; isFavorite: boolean; reviewCount: number; lastReviewedAt: string | null } | null;
  word: string;
  meaning: string;
  definition: string | null;
  partOfSpeech: string | null;
  category: string | null;
  level: VocabularyLevel | null;
  pronunciations: { scheme: string; value: string }[];
  examples: { sentence: string; translation: string | null }[];
  senses?: {
    partOfSpeech: string | null;
    translation: string;
    englishGloss: string | null;
    sourceMetadata?: { traditional?: string } | null;
    cefrClassification?: {
      cefrLevel: string | null;
      classificationStatus: VocabularySenseCefrClassification['classificationStatus'];
      confidence: number | null;
      sourceName: string | null;
    } | null;
    domainClassifications?: {
      isPrimary: boolean;
      classificationStatus: VocabularyDomainClassification['classificationStatus'];
      confidence: number | null;
      sourceName: string;
      domain: { slug: string; name: string; parent: { slug: string; name: string } | null };
    }[];
  }[];
  cefrClassifications?: {
    partOfSpeech: string;
    cefrLevel: string | null;
    classificationStatus: VocabularyCefrClassification['classificationStatus'];
    confidence: number | null;
    sourceName: string | null;
  }[];
  examTagAssignments?: {
    sourceName: string;
    tag: { slug: string; name: string; tagType: VocabularyExamTag['tagType'] };
  }[];
}

interface DomainOption {
  id: string;
  slug: string;
  name: string;
  parentSlug: string | null;
}

interface ExamTagOption {
  id: string;
  slug: string;
  name: string;
  tagType: VocabularyExamTag['tagType'];
  description: string;
}

function mapApiVocabulary(item: ApiVocabularyItem, languageCode: string): VocabularyEntry {
  const pronunciations = Object.fromEntries(item.pronunciations.map(({ scheme, value }) => {
    const key = scheme === 'SIMPLIFIED' ? 'simplified' : scheme.toLowerCase();
    return [key, value];
  })) as VocabularyEntry['pronunciation'];
  const example = item.examples[0];
  return {
    id: (!item.canEdit ? VOCABULARY_BY_LANGUAGE[languageCode]?.find((entry) => entry.word.toLocaleLowerCase(languageCode) === item.word.toLocaleLowerCase(languageCode))?.id : undefined) ?? item.id,
    serverId: item.id,
    canEdit: item.canEdit,
    word: item.word,
    pronunciation: { ...pronunciations, traditional: item.senses?.[0]?.sourceMetadata?.traditional },
    partOfSpeech: item.partOfSpeech ?? '',
    translation: item.meaning,
    senses: item.senses?.map((sense): VocabularySense => ({
      partOfSpeech: sense.partOfSpeech ?? '',
      translation: sense.translation,
      ...(sense.englishGloss ? { englishGloss: sense.englishGloss } : {}),
      ...(sense.cefrClassification ? { cefrClassification: sense.cefrClassification } : {}),
      domainClassifications: sense.domainClassifications?.map(({ isPrimary, classificationStatus, confidence, sourceName, domain }) => ({
        slug: domain.slug,
        name: domain.name,
        parentSlug: domain.parent?.slug ?? null,
        parentName: domain.parent?.name ?? null,
        isPrimary,
        classificationStatus,
        confidence,
        sourceName,
      })),
    })),
    cefrClassifications: item.cefrClassifications?.map(({ partOfSpeech, cefrLevel, classificationStatus, confidence, sourceName }) => ({
      partOfSpeech,
      cefrLevel,
      classificationStatus,
      confidence,
      sourceName,
    })),
    examTags: [...new Map((item.examTagAssignments ?? []).map(({ tag }) => {
      const current = item.examTagAssignments?.filter((assignment) => assignment.tag.slug === tag.slug) ?? [];
      return [tag.slug, {
        slug: tag.slug,
        name: tag.name,
        tagType: tag.tagType,
        sourceNames: [...new Set(current.map((assignment) => assignment.sourceName))],
      }];
    })).values()],
    definition: item.definition ?? '',
    example: example?.sentence ?? '',
    exampleTranslation: example?.translation ?? '',
    category: item.category ?? 'Personal',
    level: item.level,
  };
}

const filterNames: Record<string,string> = {
  'All levels':'Mọi trình độ', 'All words':'Tất cả từ', 'All categories':'Mọi chủ đề',
  Beginner:'Cơ bản', Intermediate:'Trung cấp', Advanced:'Nâng cao', Learned:'Đã thuộc', 'To learn':'Đang học', Favorites:'Đã lưu',
};
function InputField({ label, children }: { label: string; children: ReactNode }) {
  return <FormField label={label}>{children}</FormField>;
}

function formatPronunciation(pronunciation: VocabularyEntry['pronunciation']): string {
  return pronunciation.ipa ?? pronunciation.pinyin ?? pronunciation.romaji ?? pronunciation.romanization ?? pronunciation.hiragana ?? pronunciation.katakana ?? pronunciation.hangul ?? '';
}

function isSkillLevel(value: string): value is VocabularyLevel {
  return value === 'Beginner' || value === 'Intermediate' || value === 'Advanced';
}
