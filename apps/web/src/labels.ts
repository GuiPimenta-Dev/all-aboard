import { useState } from 'react';

/** Idioma de cada dev (decisão 37): escolhido uma vez, guardado no navegador. */
export const LANGUAGES = [
  ['pt-BR', 'Português'],
  ['en', 'English'],
  ['es', 'Español'],
] as const;

export const useLanguage = () => {
  const [language, set] = useState(() => localStorage.getItem('language') ?? 'pt-BR');
  return [
    language,
    (l: string) => {
      localStorage.setItem('language', l);
      set(l);
    },
  ] as const;
};

export const TRAIL_STATUS: Record<string, string> = {
  planning: 'planejando',
  draft: 'rascunho',
  generating: 'gerando',
  ready: 'pronta',
  failed: 'falhou',
};

/** Etapas que o dev vê enquanto o Capítulo é feito (decisão 45). */
export const CHAPTER_STATUS: Record<string, string> = {
  pending: 'na fila',
  scripting: 'escrevendo o Roteiro',
  reviewing: 'com os Revisores',
  scenes: 'planejando as Cenas',
  narrating: 'narrando',
  rendering: 'renderizando',
  ready: 'pronto',
  failed: 'falhou',
  outdated: 'desatualizado',
};

export const go = (path: string) => {
  location.hash = path;
};
