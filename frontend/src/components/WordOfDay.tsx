import { useState } from 'react';
import { Volume2, Bookmark, BookmarkCheck, Sparkles } from 'lucide-react';
import { useLearningStore } from '../data/LearningStore';
import Card from './ui/Card';

interface WordOfDayProps {
  wordId?: string;
  languageCode?: string;
  meaningLanguageCode?: string;
  exampleLanguageCode?: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  vietnamese: string;
  definition: string;
  exampleEn: string;
  exampleVi: string;
}

export default function WordOfDay({
  wordId: requestedWordId,
  languageCode = 'en',
  meaningLanguageCode = 'VI',
  exampleLanguageCode = 'VI',
  word,
  ipa,
  partOfSpeech,
  vietnamese,
  definition,
  exampleEn,
  exampleVi,
}: WordOfDayProps) {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioError, setAudioError] = useState('');
  const store = useLearningStore();
  const wordId = requestedWordId ?? word.toLowerCase();
  const isBookmarked = store.currentProgress.favoriteWordIds.includes(wordId);

  const handlePlayAudio = () => {
    setAudioError('');
    if (!('speechSynthesis' in window)) {
      setAudioError('Speech playback is not supported in this browser.');
      return;
    }
    setIsPlayingAudio(true);
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = languageCode;
      utterance.rate = 0.9;
      utterance.onend = () => setIsPlayingAudio(false);
      utterance.onerror = () => {
        setIsPlayingAudio(false);
        setAudioError('Speech playback could not be started.');
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsPlayingAudio(false);
      setAudioError('Speech playback could not be started.');
    }
  };

  return (
    <Card className="group flex h-full flex-col justify-between p-5 transition-colors hover:border-blue-200 sm:p-6">
      {/* Header Section */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            <Sparkles size={11} className="text-blue-600" />
            Từ của ngày
          </span>

          <button
            type="button"
            onClick={() => store.toggleFavorite(wordId)}
            aria-label={isBookmarked ? 'Remove word from saved bookmarks' : 'Bookmark this vocabulary word'}
            title={isBookmarked ? 'Saved to your flashcards' : 'Save to flashcards'}
            className={`p-2 rounded-xl border transition-all duration-200 ${
              isBookmarked
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {isBookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
          </button>
        </div>

        {/* The Word - Centerpiece Typography */}
        <div className="space-y-2 mt-2">
          <div className="flex items-baseline gap-3 flex-wrap">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {word}
            </h2>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium italic text-slate-600">
              {partOfSpeech}
            </span>
          </div>

          {/* Pronunciation & Vietnamese Meaning */}
          <div className="flex items-center gap-2.5 flex-wrap pt-1">
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1">
              <span className="font-mono text-xs tracking-wider text-slate-600">{ipa}</span>
              <button
                type="button"
                onClick={handlePlayAudio}
                aria-label="Listen to audio pronunciation"
                title="Play pronunciation"
                className={`p-1 rounded-lg transition-all duration-200 ${
                  isPlayingAudio
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-blue-700'
                }`}
              >
                <Volume2 size={15} className={isPlayingAudio ? 'animate-pulse' : ''} />
              </button>
            </div>

            <span className="inline-flex items-baseline gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1">
              <span className="text-[9px] font-semibold text-slate-500">{meaningLanguageCode}</span>
              <span className="text-xs font-semibold text-slate-800">{vietnamese}</span>
            </span>
          </div>
          {audioError && <p role="status" className="mt-2 text-xs text-slate-500">{audioError}</p>}
        </div>

        {/* English Definition */}
        <p className="mt-3.5 text-sm font-normal leading-relaxed text-slate-600">
          {definition}
        </p>
      </div>

      {/* Bilingual Example Sentences */}
      {exampleEn && <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start gap-2.5">
            <span className="shrink-0 rounded border border-blue-100 bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-700">
              {languageCode.toUpperCase()}
            </span>
            <p className="text-xs font-medium leading-relaxed text-slate-700">
              &ldquo;{exampleEn}&rdquo;
            </p>
          </div>

          <div className="flex items-start gap-2.5 border-t border-slate-200 pt-2">
            <span className="shrink-0 rounded border border-slate-200 bg-surface px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
              {exampleLanguageCode}
            </span>
            <p className="text-xs leading-relaxed text-slate-600">
              &ldquo;{exampleVi}&rdquo;
            </p>
          </div>
        </div>
      </div>}
    </Card>
  );
}
