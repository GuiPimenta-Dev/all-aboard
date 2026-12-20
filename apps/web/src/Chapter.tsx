import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Thumbnail } from '@remotion/player';
import { Scene } from '@onboarded/cenas/scene';
import { Theme, VIDEO, type SceneProps } from '@onboarded/cenas/schemas';
import { SECTION_TITLES, type ScriptSectionKind } from '@onboarded/domain';
import { api, type AnswerView, type ChapterView, type SceneView } from './api.js';
import { CHAPTER_STATUS, go } from './labels.js';
import { toVtt } from './vtt.js';

/**
 * Capítulo (ADR 0009): o vídeo para entender e a página interativa para consultar, das mesmas Cenas.
 * Clicar numa Cena leva o vídeo até ela; cada afirmação liga para o Trecho que a prova.
 */
export const ChapterPage = ({ id, trailId }: { id: string; trailId: string | null }) => {
  const [ch, setCh] = useState<ChapterView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [query, setQuery] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    api.chapter(id).then(setCh, (e: Error) => setError(e.message));
  }, [id]);

  const video = ch?.video ?? null;
  const vttUrl = useMemo(
    () =>
      video?.scenes.length
        ? URL.createObjectURL(new Blob([toVtt(video.scenes)], { type: 'text/vtt' }))
        : null,
    [video],
  );
  const theme = useMemo(() => (video ? Theme.parse(video.theme) : null), [video]);

  if (error) return <p className="error">{error}</p>;
  if (!ch) return <p className="muted">Carregando…</p>;

  const seek = (ms: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = ms / 1000;
    void v.play();
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const current = video?.scenes.findLast((s) => s.startMs <= now * 1000);
  const q = query.trim().toLowerCase();
  const match = (t: string) => !q || t.toLowerCase().includes(q);
  // Seções do Roteiro, mais as de Cenas que não batem com nenhuma (para nenhuma Cena sumir).
  const sections = [
    ...(ch.script?.sections ?? []),
    ...[...new Set((video?.scenes ?? []).map((s) => s.section))]
      .filter((k) => !ch.script?.sections.some((sec) => sec.kind === k))
      .map((k) => ({
        kind: k,
        heading: SECTION_TITLES[k as ScriptSectionKind] ?? k,
        claims: [] as Array<{ id: string; text: string; snippetIds: string[] }>,
      })),
  ];
  const citation = new Map(ch.citations.map((c, i) => [c.snippetId, { ...c, n: i + 1 }]));

  return (
    <div className="stack">
      <div>
        {trailId ? (
          <a href={`#/trilha/${trailId}`} className="muted">
            ← Trilha
          </a>
        ) : null}
        <h1>{ch.title}</h1>
        {ch.status !== 'ready' ? (
          <p className="warn-text">
            {CHAPTER_STATUS[ch.status] ?? ch.status}
            {ch.statusReason ? `: ${ch.statusReason}` : ''}
          </p>
        ) : null}
      </div>

      {video?.url ? (
        <div className="player">
          <video
            ref={videoRef}
            src={video.url}
            controls
            onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
          >
            {/* Legendas desligadas por padrão (decisão 40). */}
            {vttUrl ? (
              <track kind="subtitles" src={vttUrl} srcLang={ch.language} label="Legendas" />
            ) : null}
          </video>
          <ol className="scenes">
            {video.scenes.map((s) => (
              <li key={s.index} className={s === current ? 'on' : ''}>
                <button className="link" onClick={() => seek(s.startMs)}>
                  <span className="muted small">{clock(s.startMs)}</span> {sceneTitle(s)}
                </button>
              </li>
            ))}
          </ol>
        </div>
      ) : video ? (
        <p className="muted">Vídeo: {CHAPTER_STATUS[video.status] ?? video.status}</p>
      ) : null}

      <Ask
        chapterId={ch.id}
        trailId={trailId}
        section={current?.section ?? null}
        pause={() => videoRef.current?.pause()}
      />
      <Feedback chapterId={ch.id} trailId={trailId} />

      <div className="row">
        <h2 className="grow">Para consultar</h2>
        <input
          type="search"
          placeholder="Buscar no Capítulo"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {sections.map((sec) => {
        const scenes = (video?.scenes ?? []).filter(
          (s) => s.section === sec.kind && (match(s.narration) || match(JSON.stringify(s.data))),
        );
        const claims = sec.claims.filter((c) => match(c.text));
        if (q && !scenes.length && !claims.length) return null;
        return (
          <section key={sec.kind} className="card stack">
            <h3>
              {sec.heading}{' '}
              {sec.heading !== SECTION_TITLES[sec.kind as ScriptSectionKind] ? (
                <span className="muted small">
                  {SECTION_TITLES[sec.kind as ScriptSectionKind] ?? sec.kind}
                </span>
              ) : null}
            </h3>
            {theme && scenes.length ? (
              <div className="thumbs">
                {scenes.map((s) => (
                  <button
                    key={s.index}
                    className="thumb"
                    title="Ver no vídeo"
                    onClick={() => seek(s.startMs)}
                  >
                    <SceneStill scene={s} theme={theme} />
                  </button>
                ))}
              </div>
            ) : null}
            <ul className="claims">
              {claims.map((c) => (
                <li key={c.id}>
                  {c.text}{' '}
                  {c.snippetIds.map((sid) => {
                    const cit = citation.get(sid);
                    return cit ? (
                      <a
                        key={sid}
                        className="cite"
                        href={cit.url ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        title={`${cit.locator}${cit.public ? ' (página pública)' : ''}`}
                      >
                        [{cit.n}]
                      </a>
                    ) : null;
                  })}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {ch.script?.gaps.length ? (
        <section className="card warn">
          <strong>O que este Capítulo não pôde afirmar</strong>
          <ul>
            {ch.script.gaps.map((g, i) => (
              <li key={i}>
                {g.topic} <span className="muted">({g.reason})</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {ch.citations.length ? (
        <section>
          <h3>Trechos citados</h3>
          <ol className="sources">
            {ch.citations.map((c) => (
              <li key={c.snippetId}>
                {c.url ? (
                  <a href={c.url} target="_blank" rel="noreferrer">
                    {c.locator}
                  </a>
                ) : (
                  c.locator
                )}
                {c.public ? <span className="muted small"> · página pública</span> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
};

/** A Cena desenhada parada, com o mesmo componente do vídeo (decisão 75). */
const SceneStill = ({ scene, theme }: { scene: SceneView; theme: Theme }) => {
  const frames = Math.max(1, Math.round(((scene.durationMs ?? 4000) / 1000) * VIDEO.fps));
  return (
    <Thumbnail
      component={Scene}
      compositionWidth={VIDEO.width}
      compositionHeight={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={frames}
      // Quase no fim: tudo já entrou, antes do fade de saída.
      frameToDisplay={Math.max(0, frames - 12)}
      inputProps={{
        scene: { type: scene.type, data: scene.data } as SceneProps,
        theme,
        audioSrc: null,
        durationInFrames: frames,
        section: null,
      }}
      style={{ width: '100%' }}
    />
  );
};

/**
 * Botão perguntar (decisões 38 e 47): pausa o vídeo e manda a Dúvida com a seção em que o dev está.
 * A resposta só traz o que o Revisor de fidelidade confirmou; Dúvida grande pode virar Pedido.
 */
const Ask = ({
  chapterId,
  trailId,
  section,
  pause,
}: {
  chapterId: string;
  trailId: string | null;
  section: string | null;
  pause: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<AnswerView | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open)
    return (
      <div className="row">
        <button
          onClick={() => {
            pause();
            setOpen(true);
          }}
        >
          Perguntar
        </button>
      </div>
    );

  const ask = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAnswer(null);
    setError(null);
    api
      .ask(chapterId, question, section)
      .then(setAnswer, (err: Error) => setError(err.message))
      .finally(() => setBusy(false));
  };
  // Vira Pedido e acrescenta Capítulos à Trilha, como o "não entendi" (decisão 9).
  const toRequest = (id: string) =>
    void api
      .feedback(chapterId, { kind: 'confused', note: question, trailId: id })
      .then(() => go(`/trilha/${id}`));

  return (
    <section className="card stack">
      <form className="row" onSubmit={ask}>
        <input
          className="grow"
          autoFocus
          placeholder="Qual é a sua dúvida?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button type="submit" disabled={busy || !question.trim()}>
          {busy ? 'Procurando nas Fontes…' : 'Perguntar'}
        </button>
        <button type="button" className="ghost" onClick={() => setOpen(false)}>
          Fechar
        </button>
      </form>
      {error ? <p className="error">{error}</p> : null}
      {answer ? (
        <>
          {answer.claims.length ? (
            <ul className="claims">
              {answer.claims.map((c, i) => (
                <li key={i}>
                  {c.text}{' '}
                  {c.snippets.map((s) => (
                    <a
                      key={s.snippetId}
                      className="cite"
                      href={s.url ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                      title={`${s.locator}${s.isPublic ? ' (página pública)' : ''}`}
                    >
                      [{s.locator}]
                    </a>
                  ))}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Não achei nada nas Fontes que responda isso com segurança.</p>
          )}
          {answer.dropped ? (
            <p className="muted small">
              {answer.dropped} parte(s) da resposta saíram porque o Revisor não confirmou.
            </p>
          ) : null}
          {trailId && (answer.tooBig || !answer.claims.length) ? (
            <div className="row">
              <span className="muted">
                {answer.tooBig ? 'Isso dá um Capítulo inteiro.' : 'Quer que vire um Pedido?'}
              </span>
              <button className="ghost" onClick={() => toRequest(trailId)}>
                Acrescentar à Trilha
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
};

const Feedback = ({ chapterId, trailId }: { chapterId: string; trailId: string | null }) => {
  const [state, setState] = useState<'idle' | 'note' | 'sent'>('idle');
  const [note, setNote] = useState('');
  if (state === 'sent') return <p className="muted">Obrigado.</p>;
  return (
    <div className="row">
      <span className="muted">Fez sentido?</span>
      <button
        className="ghost"
        onClick={() =>
          void api.feedback(chapterId, { kind: 'understood' }).then(() => setState('sent'))
        }
      >
        Entendi
      </button>
      {state === 'note' ? (
        <form
          className="row grow"
          onSubmit={(e) => {
            e.preventDefault();
            // Dúvida vira Pedido e acrescenta Capítulos à Trilha (decisão 38).
            void api
              .feedback(chapterId, { kind: 'confused', note, ...(trailId ? { trailId } : {}) })
              .then(() => (trailId ? go(`/trilha/${trailId}`) : setState('sent')));
          }}
        >
          <input
            className="grow"
            autoFocus
            placeholder="O que não ficou claro?"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="submit" disabled={!note.trim()}>
            Enviar
          </button>
        </form>
      ) : (
        <button className="ghost" onClick={() => setState('note')}>
          Não entendi
        </button>
      )}
    </div>
  );
};

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Um rótulo curto da Cena para a lista ao lado do vídeo. */
const sceneTitle = (s: SceneView) => {
  const d = s.data as Record<string, unknown>;
  const t = d.heading ?? d.title ?? d.term ?? d.question;
  return typeof t === 'string' ? t : (SECTION_TITLES[s.section as ScriptSectionKind] ?? s.type);
};
