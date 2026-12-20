import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Thumbnail } from '@remotion/player';
import { Scene } from '@onboarded/cenas/scene';
import { Theme, VIDEO, type SceneProps } from '@onboarded/cenas/schemas';
import { chapterLabels, type ScriptSectionKind } from '@onboarded/domain';
import { api, type AnswerView, type ChapterView, type SceneView, type TrailView } from './api.js';
import { CHAPTER_STATUS, go } from './labels.js';
import { toVtt } from './vtt.js';
import { dueCheckpoint } from './checkpoint.js';
import { biggestDrop, sceneNotes } from './usage.js';

/**
 * Capítulo (ADR 0009): o vídeo para entender e a página interativa para consultar, das mesmas Cenas.
 * Clicar numa Cena leva o vídeo até ela; cada afirmação liga para o Trecho que a prova.
 */
export const ChapterPage = ({ id, trailId }: { id: string; trailId: string | null }) => {
  const [ch, setCh] = useState<ChapterView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [query, setQuery] = useState('');
  const [askOpen, setAskOpen] = useState(false);
  const [trail, setTrail] = useState<TrailView | null>(null);
  // Checagem (decisão 39) em que o vídeo parou, e as que já apareceram.
  const [checkpoint, setCheckpoint] = useState<SceneView | null>(null);
  const shown = useRef(new Set<number>());
  // Uso medido (decisão 42): Cenas alcançadas nesta visita, pausa feita pela página e último tempo.
  const reached = useRef(new Set<number>());
  const autoPause = useRef(false);
  const lastTime = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    api.chapter(id).then(setCh, (e: Error) => setError(e.message));
    if (trailId) api.trail(trailId).then(setTrail, () => setTrail(null));
  }, [id, trailId]);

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
  // Textos fixos do Capítulo no idioma dele (decisão 37); a interface segue em português.
  const labels = chapterLabels(ch.language);

  const seek = (ms: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = ms / 1000;
    void v.play();
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const current = video?.scenes.findLast((s) => s.startMs <= now * 1000);
  const sceneAt = (seconds: number) =>
    video?.scenes.findLast((s) => s.startMs <= seconds * 1000) ?? video?.scenes[0];
  const track = (
    scene: number | undefined,
    kind: 'reached' | 'pause' | 'rewind' | 'question' | 'unsure',
  ) => {
    if (video && scene !== undefined)
      void api.usage(ch.id, video.id, [{ scene, kind }]).catch(() => undefined);
  };
  const pauseByPage = () => {
    const v = videoRef.current;
    if (v && !v.paused) {
      autoPause.current = true;
      v.pause();
    }
  };
  // Pausa no fim de cada checagem, uma vez por visita (decisão 39).
  const onTime = (v: HTMLVideoElement) => {
    setNow(v.currentTime);
    lastTime.current = v.currentTime;
    const at = sceneAt(v.currentTime);
    if (at && !v.paused && !reached.current.has(at.index)) {
      reached.current.add(at.index);
      track(at.index, 'reached');
    }
    const ms = v.currentTime * 1000;
    const due = dueCheckpoint(video?.scenes ?? [], ms, shown.current);
    if (!due) return;
    shown.current.add(due.index);
    pauseByPage();
    setCheckpoint(due);
  };
  // Capítulos pré-requisito que vêm antes deste na Trilha: o atalho do "ainda não".
  const items = trail?.trail.items ?? [];
  const here = items.findIndex((i) => i.chapterId === id);
  const prerequisites = items
    .slice(0, Math.max(0, here))
    .filter((i) => i.reason === 'prerequisite')
    .map((i) => trail!.chapters.find((c) => c.chapterId === i.chapterId))
    .filter((c) => c !== undefined);
  const q = query.trim().toLowerCase();
  const match = (t: string) => !q || t.toLowerCase().includes(q);
  // Seções do Roteiro, mais as de Cenas que não batem com nenhuma (para nenhuma Cena sumir).
  const sections = [
    ...(ch.script?.sections ?? []),
    ...[...new Set((video?.scenes ?? []).map((s) => s.section))]
      .filter((k) => !ch.script?.sections.some((sec) => sec.kind === k))
      .map((k) => ({
        kind: k,
        heading: labels.sections[k as ScriptSectionKind] ?? k,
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
        {video?.usage.visits ? <UsageSummary video={video} sections={labels.sections} /> : null}
      </div>

      {video?.url ? (
        <div className="player">
          <video
            ref={videoRef}
            src={video.url}
            controls
            onTimeUpdate={(e) => onTime(e.currentTarget)}
            onPlay={() => setCheckpoint(null)}
            onPause={(e) => {
              const v = e.currentTarget;
              if (autoPause.current || v.ended) autoPause.current = false;
              else track(sceneAt(v.currentTime)?.index, 'pause');
            }}
            onSeeking={(e) => {
              // No "seeking" o tempo já é o novo e lastTime ainda é o de antes do pulo.
              const v = e.currentTarget;
              if (v.currentTime < lastTime.current - 1)
                track(sceneAt(v.currentTime)?.index, 'rewind');
            }}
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
                  <span className="muted small">{clock(s.startMs)}</span>{' '}
                  {sceneTitle(s, labels.sections)}
                </button>
                {sceneNotes(s.usage) ? (
                  <div className="muted small">{sceneNotes(s.usage)}</div>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : video ? (
        <p className="muted">Vídeo: {CHAPTER_STATUS[video.status] ?? video.status}</p>
      ) : null}

      {checkpoint ? (
        <Checkpoint
          scene={checkpoint}
          prerequisites={prerequisites}
          trailId={trailId}
          onContinue={() => {
            setCheckpoint(null);
            void videoRef.current?.play();
          }}
          onReview={() => {
            const first = video?.scenes.find((s) => s.section === checkpoint.section);
            setCheckpoint(null);
            seek(first?.startMs ?? checkpoint.startMs);
          }}
          onUnsure={() => track(checkpoint.index, 'unsure')}
          onAsk={() => {
            setCheckpoint(null);
            setAskOpen(true);
          }}
        />
      ) : null}
      <Ask
        chapterId={ch.id}
        trailId={trailId}
        section={(checkpoint ?? current)?.section ?? null}
        open={askOpen}
        onOpen={() => {
          pauseByPage();
          setAskOpen(true);
        }}
        onAsked={() => track((checkpoint ?? current)?.index, 'question')}
        onClose={() => setAskOpen(false)}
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
              {sec.heading !== labels.sections[sec.kind as ScriptSectionKind] ? (
                <span className="muted small">
                  {labels.sections[sec.kind as ScriptSectionKind] ?? sec.kind}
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
                    <SceneStill scene={s} theme={theme} checkpointLabel={labels.checkpoint} />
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
const SceneStill = ({
  scene,
  theme,
  checkpointLabel,
}: {
  scene: SceneView;
  theme: Theme;
  checkpointLabel: string;
}) => {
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
        checkpointLabel,
      }}
      style={{ width: '100%' }}
    />
  );
};

/**
 * Checagem leve no fim de uma parte (decisão 39): "faz sentido?". Se não, atalhos para rever a
 * parte, para o Capítulo pré-requisito ou para perguntar. Sem quiz e sem nota.
 */
const Checkpoint = ({
  scene,
  prerequisites,
  trailId,
  onContinue,
  onReview,
  onUnsure,
  onAsk,
}: {
  scene: SceneView;
  prerequisites: Array<{ chapterId: string; title: string }>;
  trailId: string | null;
  onContinue: () => void;
  onReview: () => void;
  onUnsure: () => void;
  onAsk: () => void;
}) => {
  const [unsure, setUnsure] = useState(false);
  const d = scene.data as { question?: string; hint?: string };
  return (
    <section className="card stack checkpoint">
      <strong>{d.question ?? 'Faz sentido?'}</strong>
      {d.hint ? <span className="muted">{d.hint}</span> : null}
      {unsure ? (
        <div className="row">
          <button className="ghost" onClick={onReview}>
            Rever esta parte
          </button>
          {prerequisites.map((c) => (
            <a
              key={c.chapterId}
              className="button ghost"
              href={`#/capitulo/${c.chapterId}${trailId ? `?trilha=${trailId}` : ''}`}
            >
              Ver antes: {c.title}
            </a>
          ))}
          <button onClick={onAsk}>Perguntar</button>
        </div>
      ) : (
        <div className="row">
          <button onClick={onContinue}>Sim, continuar</button>
          <button
            className="ghost"
            onClick={() => {
              setUnsure(true);
              onUnsure();
            }}
          >
            Ainda não
          </button>
        </div>
      )}
    </section>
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
  open,
  onOpen,
  onClose,
  onAsked,
}: {
  chapterId: string;
  trailId: string | null;
  section: string | null;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onAsked: () => void;
}) => {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<AnswerView | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open)
    return (
      <div className="row">
        <button onClick={onOpen}>Perguntar</button>
      </div>
    );

  const ask = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    onAsked();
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
        <button type="button" className="ghost" onClick={onClose}>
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

/** Quantas visitas, quantas chegaram ao fim e onde o Capítulo mais perde gente (decisão 42). */
const UsageSummary = ({
  video,
  sections,
}: {
  video: NonNullable<ChapterView['video']>;
  sections: Record<ScriptSectionKind, string>;
}) => {
  const { visits, finished } = video.usage;
  const drop = biggestDrop(video.scenes);
  return (
    <p className="muted small">
      {visits} {visits === 1 ? 'visita' : 'visitas'} · {Math.round((finished / visits) * 100)}% até
      o fim
      {drop
        ? ` · mais gente para depois de "${sceneTitle(drop.scene, sections)}" (${drop.lost})`
        : ''}
    </p>
  );
};

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Um rótulo curto da Cena para a lista ao lado do vídeo. */
const sceneTitle = (s: SceneView, sections: Record<ScriptSectionKind, string>) => {
  const d = s.data as Record<string, unknown>;
  const t = d.heading ?? d.title ?? d.term ?? d.question;
  return typeof t === 'string' ? t : (sections[s.section as ScriptSectionKind] ?? s.type);
};
