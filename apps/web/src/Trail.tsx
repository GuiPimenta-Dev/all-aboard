import { useEffect, useRef, useState } from 'react';
import { api, type TrailView } from './api.js';
import { CHAPTER_STATUS, TRAIL_STATUS } from './labels.js';

const BUSY = new Set(['planning', 'generating']);

/**
 * Trilha: Capítulos em ordem, com o progresso de cada um enquanto é feito (decisões 44 e 45).
 * Em rascunho dá para tirar Capítulos antes de gerar; quando fica pronta, o navegador avisa.
 */
export const TrailPage = ({ id }: { id: string }) => {
  const [view, setView] = useState<TrailView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const status = view?.trail.status;
  const last = useRef<string | undefined>(undefined);

  useEffect(() => {
    let stop = false;
    const load = () =>
      api.trail(id).then(
        (v) => !stop && setView(v),
        (e: Error) => !stop && setError(e.message),
      );
    void load();
    // Enquanto planeja ou gera, acompanha a cada 3 s.
    const t = setInterval(() => BUSY.has(last.current ?? 'planning') && void load(), 3000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [id]);

  useEffect(() => {
    if (
      last.current === 'generating' &&
      status === 'ready' &&
      Notification.permission === 'granted'
    )
      new Notification('Trilha pronta', { body: view?.trail.title });
    last.current = status;
  }, [status, view?.trail.title]);

  if (error) return <p className="error">{error}</p>;
  if (!view) return <p className="muted">Carregando…</p>;
  const { trail, chapters, done, total } = view;

  const act = async (f: () => Promise<TrailView>) => {
    setError(null);
    try {
      setView(await f());
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="stack">
      <div>
        <a href="#/" className="muted">
          ← Trilhas
        </a>
        <h1>{trail.title}</h1>
        <p className="muted">
          {TRAIL_STATUS[trail.status] ?? trail.status}
          {total ? ` · ${done} de ${total} Capítulos prontos` : ''}
          {trail.statusReason ? ` · ${trail.statusReason}` : ''}
        </p>
        {total ? (
          <div className="bar">
            <div style={{ width: `${(done / total) * 100}%` }} />
          </div>
        ) : null}
      </div>

      {trail.status === 'draft' ? (
        <div className="row">
          <button
            onClick={() => {
              void Notification.requestPermission();
              void act(() => api.generate(id));
            }}
          >
            Gerar {total} Capítulos
          </button>
          <span className="muted">Tire o que você já sabe antes de gerar.</span>
        </div>
      ) : null}

      {trail.gaps.length ? (
        <section className="card warn">
          <strong>Não temos Fonte sobre:</strong>
          <ul>
            {trail.gaps.map((g, i) => (
              <li key={i}>
                {g.topic} <span className="muted">({g.reason})</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ol className="chapters">
        {chapters.map((c, i) => {
          const item = trail.items.find((it) => it.chapterId === c.chapterId);
          const ready = c.status === 'ready';
          return (
            <li key={c.chapterId} className={ready ? 'ready' : ''}>
              <span className="n">{i + 1}</span>
              <div className="grow">
                {ready ? (
                  <a href={`#/capitulo/${c.chapterId}?trilha=${id}`}>{c.title}</a>
                ) : (
                  <span>{c.title}</span>
                )}
                <div className="muted small">
                  {item?.reason === 'prerequisite' ? 'pré-requisito · ' : ''}
                  {c.reused ? 'reaproveitado · ' : ''}
                  {CHAPTER_STATUS[c.status] ?? c.status}
                  {c.status === 'failed' && c.statusReason ? `: ${c.statusReason}` : ''}
                </div>
              </div>
              {trail.status === 'draft' ? (
                <button
                  className="ghost small"
                  onClick={() => void act(() => api.removeChapter(id, c.chapterId))}
                >
                  Tirar
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
