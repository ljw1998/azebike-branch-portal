import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import zhCN from './locales/zh-CN.json';
import msMY from './locales/ms-MY.json';

export const LANGUAGE_STORAGE_KEY = 'az_branch_language';
export const SUPPORTED_LANGUAGES = ['en', 'zh-CN', 'ms-MY'];
export const DEFAULT_LANGUAGE = 'en';

const detectLanguage = () => {
  const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (stored && SUPPORTED_LANGUAGES.includes(stored)) return stored;
  return DEFAULT_LANGUAGE;
};

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      'zh-CN': { translation: zhCN },
      'ms-MY': { translation: msMY },
    },
    lng: detectLanguage(),
    fallbackLng: DEFAULT_LANGUAGE,
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });

export default i18n;
