import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { en } from './en.ts';

export type TranslationKey = keyof typeof en;

/** Every string a screen can show. A language is only usable once it is complete. */
export type Dictionary = Readonly<Record<TranslationKey, string>>;

/**
 * English only. Tamil was dropped on the owner's instruction (27 November 2026); see
 * PLAN.md P6.12.
 *
 * The mechanism is left in place because it costs nothing and is the useful half: adding
 * a language to this union will not compile until its dictionary holds every key, so a
 * half-translated screen is a CI failure rather than a gap somebody finds court-side
 * (D-18).
 */
export type Lang = 'en';

const dictionaries: Record<Lang, Dictionary> = { en };

export const LANGUAGE_STORAGE_KEY = 'snc.lang';

function isLang(value: string | null): value is Lang {
  return value !== null && Object.hasOwn(dictionaries, value);
}

function readStoredLang(): Lang {
  // Private browsing and locked-down kiosk browsers can throw on localStorage access,
  // and a TV board must never fail to start over a language preference.
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLang(stored)) return stored;
  } catch {
    // fall through to the default
  }
  return 'en';
}

export type TranslationParams = Readonly<Record<string, string | number>>;

/** Replaces every {placeholder} that has a matching parameter. */
export function interpolate(template: string, params?: TranslationParams): string {
  if (params === undefined) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined ? whole : String(value);
  });
}

export type Translate = (key: TranslationKey, params?: TranslationParams) => string;

interface I18nValue {
  readonly lang: Lang;
  readonly t: Translate;
  readonly setLang: (lang: Lang) => void;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readStoredLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // A preference that cannot be saved is not worth failing a screen over.
    }
  }, []);

  const value = useMemo<I18nValue>(() => {
    const dictionary = dictionaries[lang];
    return {
      lang,
      setLang,
      t: (key, params) => interpolate(dictionary[key], params),
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (value === null) {
    throw new Error('useI18n must be used inside an I18nProvider');
  }
  return value;
}

/** The common case: `const t = useT()`. */
export function useT(): Translate {
  return useI18n().t;
}
