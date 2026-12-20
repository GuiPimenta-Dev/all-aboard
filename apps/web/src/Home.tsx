import { useEffect, useState } from 'react';
import { api, type TrailSummary } from './api.js';
import { go, LANGUAGES, TRAIL_STATUS, useLanguage } from './labels.js';

/** Pedido em texto livre → Trilha (decisão 29), e a Trilha de boas-vindas (decisão 31). */
export const Home = () => {
  const [text, setText] = useState('');
  const [language, setLanguage] = useLanguage();
  const [trails, setTrails] = useState<TrailSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.trails().then(setTrails, (e: Error) => setError(e.message));
  }, []);

  const run = async (f: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try {
      go(`/trilha/${await f()}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <section className="card">
        <h1>O que você quer entender?</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim().length >= 3)
              void run(async () => (await api.request(text.trim(), language)).trailId);
          }}
          className="stack"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ex.: como funciona o trafficking de um media plan?"
            rows={3}
            autoFocus
          />
          <div className="row">
            <select value={language} onChange={(e) => setLanguage(e.target.value)}>
              {LANGUAGES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy || text.trim().length < 3}>
              Montar Trilha
            </button>
            <span className="grow" />
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={() => void run(async () => (await api.welcome(language)).trail.id)}
            >
              Trilha de boas-vindas
            </button>
          </div>
        </form>
        {error ? <p className="error">{error}</p> : null}
      </section>

      <section>
        <h2>Suas Trilhas</h2>
        {trails === null ? (
          <p className="muted">Carregando…</p>
        ) : trails.length === 0 ? (
          <p className="muted">Nenhuma Trilha ainda.</p>
        ) : (
          <ul className="list">
            {trails.map((t) => (
              <li key={t.id}>
                <a href={`#/trilha/${t.id}`}>{t.title}</a>
                <span className="muted">
                  {t.chapters} Capítulos · {TRAIL_STATUS[t.status] ?? t.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
