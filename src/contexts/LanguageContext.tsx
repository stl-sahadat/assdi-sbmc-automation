'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

type Lang = 'bn' | 'en';

interface LanguageContextValue {
  lang: Lang;
  isBangla: boolean;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  d: (val: string | number) => string;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'bn',
  isBangla: true,
  setLang: () => {},
  toggleLang: () => {},
  d: (v) => String(v),
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('bn');

  useEffect(() => {
    const saved = localStorage.getItem('sbmc_lang') as Lang | null;
    if (saved === 'bn' || saved === 'en') {
      setLangState(saved);
    }
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('sbmc_lang', next);
    }
  };

  const toggleLang = () => {
    setLang(lang === 'bn' ? 'en' : 'bn');
  };

  const d = (val: string | number) => {
    const str = String(val);
    if (lang === 'en') return str;
    return str.replace(/[0-9]/g, (w) => BN_DIGITS[Number(w)] ?? w);
  };

  return (
    <LanguageContext.Provider
      value={{
        lang,
        isBangla: lang === 'bn',
        setLang,
        toggleLang,
        d,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
