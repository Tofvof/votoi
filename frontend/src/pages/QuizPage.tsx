import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Plus, RotateCcw, Trash2, Trophy } from 'lucide-react';
import './exercises.css';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useLearningStore } from '../data/LearningStore';
import { VOCABULARY_BY_LANGUAGE, ENGLISH_QUESTIONS } from '../data/languageContent';
import { getLearningLanguage } from '../data/languages';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import LoadingState from '../components/ui/LoadingState';
import SegmentedTabs from '../components/ui/SegmentedTabs';
import StatusMessage from '../components/ui/StatusMessage';
import { SelectInput, TextArea, TextInput } from '../components/ui/FormField';

interface QuizPageProps {
  initialCategory?: 'Vocabulary' | 'Grammar' | 'All';
}

interface PracticeQuestion {
  id: string;
  prompt: string;
  options: string[];
  answer?: string;
  explanation?: string | null;
  category: 'Vocabulary' | 'Grammar' | 'TOEIC';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  correctOption?: number;
}

interface RemoteAttempt {
  score: number;
  maxScore: number;
  answers: {
    selectedOption: number | null;
    isCorrect: boolean;
    question: { id: string; correctOption: number; explanation: string | null };
  }[];
}

interface QuizQuestionDraft {
  prompt: string;
  options: string[];
  correctOption: number;
  explanation: string;
}

function createQuestionDraft(): QuizQuestionDraft {
  return { prompt: '', options: ['', '', '', ''], correctOption: 0, explanation: '' };
}

export default function QuizPage({ initialCategory = 'All' }: QuizPageProps) {
  const { user } = useAuth();
  const { preferences } = useLearningStore();
  return <QuizSession key={JSON.stringify([user?.id, preferences.targetLanguage, initialCategory])} initialCategory={initialCategory}/>;
}

function QuizSession({ initialCategory = 'All' }: QuizPageProps) {
  const store = useLearningStore();
  const auth = useAuth();
  const language = getLearningLanguage(store.preferences.targetLanguage);
  const [category, setCategory] = useState(initialCategory);
  const [difficulty, setDifficulty] = useState('All levels');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [remoteQuizId, setRemoteQuizId] = useState<string | null>(null);
  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [remoteQuizzes, setRemoteQuizzes] = useState<{ id: string; title: string; category: string; difficulty: PracticeQuestion['difficulty'] }[]>([]);
  const [remoteQuestions, setRemoteQuestions] = useState<PracticeQuestion[]>([]);
  const [remoteAttempt, setRemoteAttempt] = useState<RemoteAttempt | null>(null);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createQuizOpen, setCreateQuizOpen] = useState(false);
  const [createQuizSaving, setCreateQuizSaving] = useState(false);
  const [createQuizError, setCreateQuizError] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState<'Vocabulary' | 'Grammar'>(initialCategory === 'Grammar' ? 'Grammar' : 'Vocabulary');
  const [draftDifficulty, setDraftDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [draftQuestions, setDraftQuestions] = useState<QuizQuestionDraft[]>([createQuestionDraft()]);
  const startedAt = useRef(Date.now());
  const resultRecorded = useRef(false);
  const submissionId = useRef<string | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {mounted.current = false;};
  },[]);
  const questions: PracticeQuestion[] = auth.status === 'authenticated'
    ? remoteQuestions
    : language.code === 'zh-CN' ? (category === 'Grammar' || difficulty === 'Advanced' || difficulty === 'Intermediate' ? [] : (VOCABULARY_BY_LANGUAGE['zh-CN'] ?? []).slice(0, 4).map((entry, index, set) => ({
      id: entry.id, prompt: `“${entry.word}” có nghĩa là gì?`, options: set.map((_, i) => set[(i + index + 1) % set.length].translation), answer: entry.translation, category: 'Vocabulary', difficulty: 'Beginner',
    }))) : ENGLISH_QUESTIONS.filter((question) => question.category !== 'TOEIC' && (category === 'All' || question.category === category) && (difficulty === 'All levels' || question.difficulty === difficulty));
  const score = remoteAttempt?.score ?? questions.filter((question) => question.options[answers[question.id]] === question.answer).length;
  const maximumScore = remoteAttempt?.maxScore ?? questions.length;

  const createQuiz = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth.user || createQuizSaving) return;
    setCreateQuizSaving(true);
    setCreateQuizError('');
    try {
      const { quiz } = await apiRequest<{ quiz: {
        id: string;
        title: string;
        category: string;
        difficulty: PracticeQuestion['difficulty'];
        questions: { id: string; prompt: string; options: string[]; explanation: string | null }[];
      } }>('/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          languageCode: language.code,
          title: draftTitle,
          category: draftCategory,
          difficulty: draftDifficulty,
          questions: draftQuestions.map((question) => ({
            ...question,
            explanation: question.explanation || undefined,
            points: 1,
          })),
        }),
      });
      setRemoteQuizId(quiz.id);
      setSelectedQuizId(quiz.id);
      setRemoteQuizzes((current) => [
        { id: quiz.id, title: quiz.title, category: quiz.category, difficulty: quiz.difficulty },
        ...current.filter(({ id }) => id !== quiz.id),
      ]);
      setRemoteQuestions(quiz.questions.map((question) => ({
        ...question,
        category: draftCategory,
        difficulty: draftDifficulty,
      })));
      setRemoteAttempt(null);
      setAnswers({});
      setSubmitted(false);
      setQuestionIndex(0);
      startedAt.current = Date.now();
    submissionId.current = null;
      resultRecorded.current = false;
      setCreateQuizOpen(false);
      setDraftTitle('');
      setDraftQuestions([createQuestionDraft()]);
    } catch (error) {
      setCreateQuizError(error instanceof ApiError ? error.message : 'Chưa lưu được bài quiz.');
    } finally {
      setCreateQuizSaving(false);
    }
  };

  useEffect(() => {
    if (auth.status !== 'authenticated') {
      setRemoteQuizId(null);
      setSelectedQuizId('');
      setRemoteQuizzes([]);
      setRemoteQuestions([]);
      setRemoteAttempt(null);
      setRemoteError('');
      return undefined;
    }
    let active = true;
    setRemoteLoading(true);
    setRemoteError('');
    setRemoteQuestions([]);
    setRemoteAttempt(null);
    const query = new URLSearchParams();
    const selectedCategory = category;
    if (selectedCategory !== 'All') query.set('category', selectedCategory);
    if (difficulty !== 'All levels') query.set('difficulty', difficulty);
    void (async () => {
      try {
      const list = await apiRequest<{ quizzes: { id: string; title: string; category: string; difficulty: PracticeQuestion['difficulty'] }[] }>(`/languages/${encodeURIComponent(language.code)}/quizzes?${query.toString()}`);
      if (!active) return;
      const options = list.quizzes.filter((quiz) => quiz.category !== 'TOEIC');
      setRemoteQuizzes(options);
        const selectedQuiz = options[0];
        if (!selectedQuiz) {
        setSelectedQuizId('');
        setRemoteQuizId(null);
        setRemoteQuestions([]);
          return;
        }
      setSelectedQuizId(selectedQuiz.id);
      const detail = await apiRequest<{ quiz: { id: string; questions: Omit<PracticeQuestion, 'category' | 'difficulty'>[] } }>(`/quizzes/${selectedQuiz.id}`);
        if (!active) return;
        setRemoteQuizId(detail.quiz.id);
        setRemoteQuestions(detail.quiz.questions.map((question) => ({
          ...question,
          category: selectedQuiz.category as PracticeQuestion['category'],
          difficulty: selectedQuiz.difficulty,
        })));
      } catch (error) {
        if (active) setRemoteError(error instanceof ApiError ? error.message : 'Chưa tải được danh sách bài quiz.');
      } finally {
        if (active) setRemoteLoading(false);
      }
    })();
    return () => { active = false; };
  }, [auth.status, category, difficulty, language.code]);

  const selectRemoteQuiz = async (quizId: string) => {
    setQuestionIndex(0);
    setSelectedQuizId(quizId);
    setRemoteLoading(true);
    setRemoteError('');
    setRemoteAttempt(null);
    setAnswers({});
    setSubmitted(false);
    resultRecorded.current = false;
    startedAt.current = Date.now();
    submissionId.current = null;
    try {
      const detail = await apiRequest<{ quiz: { id: string; questions: Omit<PracticeQuestion, 'category' | 'difficulty'>[] } }>(`/quizzes/${quizId}`);
      setRemoteQuizId(detail.quiz.id);
      setRemoteQuestions(detail.quiz.questions.map((question) => ({
        ...question,
        category: remoteQuizzes.find(item=>item.id===quizId)?.category === 'Grammar' ? 'Grammar' : 'Vocabulary',
        difficulty: remoteQuizzes.find(item=>item.id===quizId)?.difficulty ?? 'Beginner',
      })));
    } catch (error) {
      setRemoteError(error instanceof ApiError ? error.message : 'Chưa tải được bài quiz đã chọn.');
    } finally {
      setRemoteLoading(false);
    }
  };

  const submit = async () => {
    if (submitted || resultRecorded.current || !questions.length) return;
    resultRecorded.current = true;
    setSubmitting(true);
    setSubmitError('');
    let resultScore = score;
    let resultMaxScore = questions.length;
    if (auth.status === 'authenticated' && remoteQuizId) {
      try {
        const result = await apiRequest<{ attempt: RemoteAttempt }>(`/quizzes/${remoteQuizId}/attempts`, {
          method: 'POST',
          body: JSON.stringify({
            submissionId: submissionId.current ??= crypto.randomUUID(),
            startedAt: new Date(startedAt.current).toISOString(),
            answers: questions.map((question) => ({
              questionId: question.id,
              selectedOption: answers[question.id] ?? null,
            })),
          }),
        });
        if (!mounted.current) return;
        setRemoteAttempt(result.attempt);
        resultScore = result.attempt.score;
        resultMaxScore = result.attempt.maxScore;
      } catch (error) {
        resultRecorded.current = false;
        setSubmitting(false);
        setSubmitError(error instanceof ApiError ? error.message : 'Chưa lưu được kết quả.');
        return;
      }
    }
    store.recordSession('quiz', Math.max(1, Math.round((Date.now() - startedAt.current) / 60000)), resultMaxScore ? Math.round((resultScore / resultMaxScore) * 100) : 0, auth.status === 'authenticated');
    setSubmitted(true);
    setSubmitting(false);
  };

  useEffect(() => {
    setCategory(initialCategory);
    setAnswers({});
    setSubmitted(false);
    resultRecorded.current = false;
  }, [initialCategory]);

  const retry = () => {
    setAnswers({});
    setSubmitted(false);
    setRemoteAttempt(null);
    setSubmitError('');
    setQuestionIndex(0);
    startedAt.current = Date.now();
    submissionId.current = null;
    resultRecorded.current = false;
  };

  const current = questions[questionIndex];
  const answered = questions.filter(item => answers[item.id] !== undefined).length;
  return <div className="exercise-page">
    <PageHeader eyebrow={language.name} title="Làm quiz" description="Chọn một đáp án cho mỗi câu rồi xem điểm và lời giải."
      actions={auth.user && <Button variant="secondary" onClick={()=>{setCreateQuizOpen(!createQuizOpen);setCreateQuizError('');}}><Plus size={16}/>{createQuizOpen ? 'Đóng trình soạn' : 'Tạo bài quiz'}</Button>}/>
    {createQuizOpen && auth.user && <section className="exercise-panel"><h2>Soạn bài quiz</h2>
            <form onSubmit={(event) => void createQuiz(event)} className="mt-5 space-y-5 border-t border-border pt-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="space-y-1.5 text-xs font-medium text-slate-700 sm:col-span-1">
                  Tên bài quiz
                  <TextInput required maxLength={150} value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} />
                </label>
                <label className="space-y-1.5 text-xs font-medium text-slate-700">
                  Chủ đề
                  <SelectInput value={draftCategory} onChange={(event) => setDraftCategory(event.target.value as 'Vocabulary' | 'Grammar')}>
                    <option value="Vocabulary">Từ vựng</option><option value="Grammar">Ngữ pháp</option>
                  </SelectInput>
                </label>
                <label className="space-y-1.5 text-xs font-medium text-slate-700">
                  Trình độ
                  <SelectInput value={draftDifficulty} onChange={(event) => setDraftDifficulty(event.target.value as typeof draftDifficulty)}>
                    <option value="Beginner">Sơ cấp</option><option value="Intermediate">Trung cấp</option><option value="Advanced">Nâng cao</option>
                  </SelectInput>
                </label>
              </div>
              {draftQuestions.map((question, questionIndex) => (
                <fieldset key={questionIndex} className="space-y-3 rounded-xl border border-border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <legend className="text-xs font-semibold text-slate-700">Câu {questionIndex + 1}</legend>
                    {draftQuestions.length > 1 && <button type="button" aria-label={`Xóa câu ${questionIndex + 1}`} onClick={() => setDraftQuestions((current) => current.filter((_, index) => index !== questionIndex))} className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"><Trash2 size={14} /></button>}
                  </div>
                  <label className="block space-y-1.5 text-xs font-medium text-slate-700">
                    Nội dung câu hỏi
                    <TextArea required maxLength={2000} value={question.prompt} onChange={(event) => setDraftQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, prompt: event.target.value } : item))} className="min-h-20" />
                  </label>
                  <p className="text-xs text-slate-500">Nhập bốn lựa chọn và đánh dấu đáp án đúng.</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, optionIndex) => (
                      <label key={optionIndex} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
                        <input type="radio" name={`correct-option-${questionIndex}`} aria-label={`Đáp án ${optionIndex + 1} đúng cho câu ${questionIndex + 1}`} checked={question.correctOption === optionIndex} onChange={() => setDraftQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, correctOption: optionIndex } : item))} />
                        <input required maxLength={500} aria-label={`Lựa chọn ${optionIndex + 1} cho câu ${questionIndex + 1}`} value={option} onChange={(event) => setDraftQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, options: item.options.map((value, valueIndex) => valueIndex === optionIndex ? event.target.value : value) } : item))} className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 focus:outline-none" />
                      </label>
                    ))}
                  </div>
                  <label className="block space-y-1.5 text-xs font-medium text-slate-700">
                    Giải thích (tùy chọn)
                    <TextInput maxLength={2000} value={question.explanation} onChange={(event) => setDraftQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, explanation: event.target.value } : item))} />
                  </label>
                </fieldset>
              ))}
              <button type="button" disabled={draftQuestions.length >= 100} onClick={() => setDraftQuestions((current) => [...current, createQuestionDraft()])} className="votoi-secondary-button min-h-9 px-3 py-2 text-xs">Thêm câu hỏi</button>
              {createQuizError && <p role="alert" className="text-xs text-rose-700">{createQuizError}</p>}
              <div className="flex justify-end">
                <button type="submit" disabled={createQuizSaving} className="votoi-primary-button">{createQuizSaving ? 'Đang lưu…' : 'Lưu và làm bài'}</button>
              </div>
            </form>

    </section>}
    <section className="quiz-tools" aria-label="Bộ lọc bài quiz">
      <SegmentedTabs label="Chủ đề" options={(['All','Vocabulary','Grammar'] as const).map(item=>({value:item,label:{All:'Tất cả',Vocabulary:'Từ vựng',Grammar:'Ngữ pháp'}[item]}))}
        value={category} onChange={item=>{setCategory(item);retry();}}/>
      <label>Trình độ <SelectInput value={difficulty} onChange={e=>{setDifficulty(e.target.value);retry();}}>
        <option value="All levels">Mọi trình độ</option><option value="Beginner">Sơ cấp</option><option value="Intermediate">Trung cấp</option><option value="Advanced">Nâng cao</option>
      </SelectInput></label>
      {auth.user && !!remoteQuizzes.length && <label>Chọn bài <SelectInput disabled={remoteLoading || submitting} value={selectedQuizId} onChange={e=>void selectRemoteQuiz(e.target.value)}>
        {remoteQuizzes.map(quiz=><option key={quiz.id} value={quiz.id}>{quiz.title}</option>)}</SelectInput></label>}
    </section>
    {submitError && <StatusMessage tone="error">{submitError}</StatusMessage>}
    {remoteError && <StatusMessage tone="error">{remoteError}</StatusMessage>}
    {remoteLoading ? <LoadingState label="Đang tải câu hỏi…"/> : !questions.length ? <EmptyState title="Chưa có bài quiz phù hợp."/>
      : submitted ? <section className="quiz-summary exercise-panel">
        <div className="quiz-summary-head"><span className="exercise-symbol"><Trophy/></span><div><h2>Kết quả bài quiz</h2><p>{maximumScore ? Math.round(score/maximumScore*100):0}% chính xác</p></div>
          <strong data-testid="quiz-score">{score}/{maximumScore}</strong></div>
        {questions.map((item,i)=>{
          const saved = remoteAttempt?.answers.find(answer=>answer.question.id===item.id);
          const correct = saved ? saved.isCorrect : item.options[answers[item.id]]===item.answer;
          const right = saved ? item.options[saved.question.correctOption] : item.answer;
          return <article key={item.id} className="quiz-review"><h3>{i+1}. {item.prompt}</h3><p className={correct?'choice-right':'choice-wrong'}>{correct?'Chính xác':`Đáp án đúng: ${right??'—'}`}</p>{(saved?.question.explanation || item.explanation) && <p>{saved?.question.explanation??item.explanation}</p>}</article>;
        })}<Button variant="secondary" onClick={retry}><RotateCcw size={16}/>Làm lại</Button>
      </section> : current && <div className="quiz-layout">
        <section className="quiz-question exercise-panel">
          <div className="review-caption"><Trophy size={17}/>Câu {questionIndex+1} / {questions.length}</div>
          <h2>{current.prompt}</h2>
          <div className="quiz-options">{current.options.map((option,i)=>
            <button key={i} type="button" disabled={submitting} aria-pressed={answers[current.id]===i} onClick={()=>setAnswers(prev=>({...prev,[current.id]:i}))}>
              <span>{String.fromCharCode(65+i)}</span>{option}</button>)}</div>
          <div className="quiz-navigation"><Button variant="secondary" disabled={!questionIndex || submitting} onClick={()=>setQuestionIndex(questionIndex-1)}><ChevronLeft size={16}/>Câu trước</Button>
            {questionIndex+1<questions.length ? <Button onClick={()=>setQuestionIndex(questionIndex+1)}>Câu tiếp <ChevronRight size={16}/></Button>
              : <Button loading={submitting} disabled={answered!==questions.length} onClick={()=>void submit()}><CheckCircle2 size={16}/>Nộp bài</Button>}</div>
        </section>
        <aside className="quiz-progress"><h2>Tiến độ làm bài</h2><p>Đã trả lời {answered}/{questions.length} câu</p>
          <progress max={questions.length} value={answered} aria-label="Tiến độ trả lời"/>
          <div>{questions.map((item,i)=><button type="button" key={item.id} disabled={submitting} aria-label={`Đến câu ${i+1}`} aria-current={questionIndex===i?'step':undefined}
            data-answered={answers[item.id]!==undefined} onClick={()=>setQuestionIndex(i)}>{i+1}</button>)}</div>
        </aside>
      </div>}
  </div>;
}
