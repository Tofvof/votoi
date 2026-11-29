export interface LearningLanguage {
  code: string;
  name: string;
  nativeName: string;
  contentAvailable: boolean;
}

export const LEARNING_LANGUAGES: LearningLanguage[] = [
  { code: 'en', name: 'Tiếng Anh', nativeName: 'English', contentAvailable: true },
  { code: 'zh-CN', name: 'Tiếng Trung', nativeName: '中文', contentAvailable: true },
];

export const NATIVE_LANGUAGES = [{ code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt' }];

export function getLearningLanguage(code: string): LearningLanguage {
  return LEARNING_LANGUAGES.find((language) => language.code === code) ?? LEARNING_LANGUAGES[0];
}
