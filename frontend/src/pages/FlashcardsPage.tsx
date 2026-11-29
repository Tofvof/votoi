import { useEffect, useRef, useState } from 'react';
import { Check, Layers, RotateCw, Trophy, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useLearningStore } from '../data/LearningStore';
import { VOCABULARY_BY_LANGUAGE, type VocabularyEntry } from '../data/languageContent';
import { getLearningLanguage } from '../data/languages';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import LoadingState from '../components/ui/LoadingState';
import StatusMessage from '../components/ui/StatusMessage';
import './exercises.css';

export default function FlashcardsPage() {
  const {user} = useAuth();
  const {preferences} = useLearningStore();
  return <ReviewDeck key={JSON.stringify([user?.id,preferences.targetLanguage])} languageCode={preferences.targetLanguage} signedIn={!!user}/>;
}

function ReviewDeck({languageCode,signedIn}:{languageCode:string;signedIn:boolean}) {
  const store = useLearningStore();
  const language = getLearningLanguage(languageCode);
  const [guestCards] = useState(() => {
    const entries = new Map<string,VocabularyEntry>();
    for (const item of [...(VOCABULARY_BY_LANGUAGE[languageCode] ?? []), ...(store.currentProgress.savedEntries ?? [])]) {
      entries.set(item.serverId ?? item.id, item);
    }
    return orderByReviewCount([...entries.values()], store.currentProgress.reviewCountByWord);
  });
  const [remoteCards,setRemoteCards] = useState<Awaited<ReturnType<typeof loadRemoteCards>>['cards']>([]);
  const [hasDeck,setHasDeck] = useState(false);
  const [cursor,setCursor] = useState<string|null>(null);
  const [pendingNext,setPendingNext] = useState(false);
  const [busy,setBusy] = useState(signedIn);
  const [error,setError] = useState('');
  const [index,setIndex] = useState(0);
  const [flipped,setFlipped] = useState(false);
  const [finished,setFinished] = useState(false);
  const [reviewed,setReviewed] = useState(0);
  const [retryLoad,setRetryLoad] = useState(0);
  const start = useRef(Date.now());
  const mounted = useRef(false);
  const lock = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {mounted.current = false;};
  },[]);
  useEffect(() => {
    if (!signedIn) return;
    let active=true;
    setBusy(true);
    setError('');
    void loadRemoteCards(languageCode).then(page=>{
      if (!active) return;
      setHasDeck(page.exists ?? false);
      setRemoteCards(page.cards);
      setCursor(page.nextCursor);
    }).catch(()=>{if(active) setError('Chưa tải được bộ thẻ. Vui lòng thử lại.');})
      .finally(()=>{if(active) setBusy(false);});
    return ()=>{active=false;};
  },[languageCode,retryLoad,signedIn]);

  const cards = signedIn ? remoteCards : guestCards;
  const card = cards[index];
  function finish() {
    setFinished(true);
    store.recordSession('flashcards',Math.max(1,Math.round((Date.now()-start.current)/60000)));
  }
  async function nextPage() {
    if (!cursor) return;
    setPendingNext(true);
    const page = await loadRemoteCards(languageCode,cursor);
    if (!mounted.current) return;
    setCursor(page.nextCursor);
    setPendingNext(false);
    setIndex(0);
    setFlipped(false);
    setRemoteCards(page.cards);
    if (!page.cards.length) finish();
  }
  async function run(operation:()=>Promise<void>) {
    if (lock.current) return;
    lock.current=true;
    setBusy(true);
    setError('');
    try {await operation();}
    catch(reason) {if(mounted.current) setError(reason instanceof ApiError ? reason.message : 'Chưa thể hoàn tất thao tác. Vui lòng thử lại.');}
    finally {lock.current=false;if(mounted.current) setBusy(false);}
  }
  function answer(known:boolean) {
    if (!card || !flipped || pendingNext || finished) return;
    void run(async()=>{
      const remote = signedIn ? remoteCards[index] : null;
      if (remote) {
        await apiRequest(`/flashcards/${encodeURIComponent(remote.remoteCardId)}/review`, {method:'POST',body:JSON.stringify({languageCode,known,syncVocabulary:true,expectedReview:remote.expectedReview})});
        if (!mounted.current) return;
        if (remote.linkedVocabularyId) {
          store.registerRemoteWordId(languageCode,remote.id,remote.linkedVocabularyId);
          store.recordWordReview(remote.id,known,true);
        }
      } else store.recordWordReview(card.id,known);
      setReviewed(n=>n+1);
      if (index+1 < cards.length) {setIndex(index+1);setFlipped(false);}
      else if (cursor) await nextPage();
      else finish();
    });
  }
  function restart() {
    start.current=Date.now();
    setReviewed(0);setFinished(false);setIndex(0);setFlipped(false);setPendingNext(false);
    if (signedIn) {setRemoteCards([]);setRetryLoad(n=>n+1);}
  }
  return <div className="exercise-page">
    <PageHeader eyebrow={language.name} title="Flashcards" description="Lật thẻ để kiểm tra trí nhớ, rồi chọn mức độ ghi nhớ của bạn."/>
    {error && <StatusMessage tone="error">{error}</StatusMessage>}
    {finished ? <section className="exercise-complete"><Trophy/><h2>Hoàn thành buổi ôn</h2><p>Bạn đã ôn {reviewed} thẻ.</p><Button onClick={restart}>Ôn tiếp <RotateCw size={16}/></Button></section>
      : pendingNext ? <section className="exercise-complete" aria-live="polite"><Layers/><h2>Đã lưu thẻ vừa ôn</h2>{busy ? <LoadingState compact label="Đang tải các thẻ tiếp theo…"/> : <Button onClick={()=>void run(nextPage)}>Tải các thẻ tiếp theo</Button>}</section>
      : !card ? <section className="exercise-complete"><Layers/>
        {busy ? <LoadingState compact label="Đang tải bộ thẻ…"/> : error ? <Button onClick={()=>setRetryLoad(n=>n+1)}>Tải lại bộ thẻ</Button> : <>
          <h2>{hasDeck ? 'Đã ôn hết thẻ đến hạn' : 'Bộ thẻ của bạn'}</h2>
          <p>{signedIn ? 'Tạo hoặc cập nhật bộ thẻ từ những từ vựng đã lưu.' : 'Chưa có thẻ cho ngôn ngữ này.'}</p>
          {signedIn && <Button onClick={()=>void run(async()=>{
            await apiRequest(`/languages/${encodeURIComponent(languageCode)}/decks/from-vocabulary`,{method:'POST'});
            if(mounted.current) restart();
          })}>{hasDeck ? 'Cập nhật bộ thẻ' : 'Tạo bộ thẻ'}</Button>}
        </>}
      </section> : <div className="review-layout">
        <section className="review-workspace">
          <div className="review-caption"><Layers size={18}/>Thẻ {reviewed+1}<span>{language.name}</span></div>
          <button type="button" aria-label={flipped ? 'Xem mặt trước' : 'Lật thẻ xem nghĩa'} className={`review-face ${flipped?'review-back':''}`} onClick={()=>setFlipped(!flipped)} disabled={busy}>
            <span className="review-side">{flipped ? 'Nghĩa tiếng Việt' : 'Từ vựng'}</span>
            <strong>{flipped ? card.translation : card.word}</strong>
            <span>{flipped ? card.example : card.pronunciation.pinyin || card.pronunciation.ipa}</span>
            {flipped && card.exampleTranslation && <small>{card.exampleTranslation}</small>}
            <span className="review-flip"><RotateCw size={15}/>{flipped ? 'Xem lại từ' : 'Chạm để lật thẻ'}</span>
          </button>
          <div className="review-actions"><Button variant="secondary" disabled={!flipped||busy} onClick={()=>answer(false)}><X size={16}/>Chưa nhớ</Button><Button disabled={!flipped||busy} onClick={()=>answer(true)}><Check size={16}/>Đã nhớ</Button></div>
        </section>
        <aside className="review-progress"><span className="exercise-symbol"><Layers/></span><h2>Buổi ôn hiện tại</h2><strong>{reviewed}</strong><p>thẻ đã ôn</p><div className="review-rule"/><small>{cursor ? 'Bộ thẻ sẽ tiếp tục khi bạn ôn hết lượt này.' : `Còn ${Math.max(0,cards.length-index)} thẻ trong lượt này.`}</small></aside>
      </div>}
  </div>;
}

async function loadRemoteCards(
  languageCode: string,
  cursor?: string,
) {
  const [deckResponse, dueResponse] = await Promise.all([
    cursor ? Promise.resolve(null) : apiRequest<{ decks: { id: string }[] }>(`/languages/${encodeURIComponent(languageCode)}/decks?limit=1`),
    apiRequest<{ cards: {
      id: string;
      progress?: { lastReviewedAt: string } | null;
      front: string;
      back: string;
      vocabularyItem: {
        id: string;
        partOfSpeech: string | null;
        definition: string | null;
        category: string | null;
        level: 'Beginner' | 'Intermediate' | 'Advanced' | null;
        pronunciations: { scheme: string; value: string }[];
        examples: { sentence: string; translation: string | null }[];
      } | null;
    }[]; nextCursor: string | null }>(`/languages/${encodeURIComponent(languageCode)}/flashcards/due?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`),
  ]);
  const cards = dueResponse.cards.map((card) => {
    const pronunciation = Object.fromEntries(card.vocabularyItem?.pronunciations.map(({ scheme, value }) => [
      scheme === 'SIMPLIFIED' ? 'simplified' : scheme.toLowerCase(),
      value,
    ]) ?? []) as VocabularyEntry['pronunciation'];
    const example = card.vocabularyItem?.examples[0];
    const wordId = card.vocabularyItem?.id ?? card.id;
    return {
      id: wordId,
      remoteCardId: card.id,
      expectedReview: card.progress?.lastReviewedAt ?? null,
      linkedVocabularyId: card.vocabularyItem?.id ?? null,
      word: card.front,
      pronunciation,
      partOfSpeech: card.vocabularyItem?.partOfSpeech ?? '',
      translation: card.back,
      definition: card.vocabularyItem?.definition ?? '',
      example: example?.sentence ?? '',
      exampleTranslation: example?.translation ?? '',
      category: card.vocabularyItem?.category ?? 'Flashcards',
      level: card.vocabularyItem?.level ?? null,
    };
  });
  return { cards, exists: deckResponse ? deckResponse.decks.length > 0 : undefined, nextCursor: dueResponse.nextCursor };
}

function orderByReviewCount<T extends { id: string }>(words: T[], reviewCounts: Record<string, number>): T[] {
  return [...words].sort((a, b) => (reviewCounts[a.id] ?? 0) - (reviewCounts[b.id] ?? 0));
}
