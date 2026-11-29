import { Languages } from 'lucide-react';
import { getLearningLanguage } from '../data/languages';

export default function LanguageContentNotice({ languageCode }: { languageCode: string }) {
  const language = getLearningLanguage(languageCode);

  return (
    <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-6 sm:p-8">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-100 bg-white text-blue-700">
        <Languages size={20} />
      </div>
      <h2 className="mt-4 text-lg font-bold text-slate-900">
        No verified {language.name} learning content
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
        Your {language.nativeName} workspace is ready and kept separate from your other languages.
        The application does not currently include verified lessons or vocabulary for this language, so nothing is
        translated or invented here. Switch back to English to continue with available content.
      </p>
    </div>
  );
}
