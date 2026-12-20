import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { NarrationPort } from '@onboarded/domain';

const run = promisify(execFile);

const probeMs = async (audio: Buffer): Promise<number> => {
  const dir = await mkdtemp(join(tmpdir(), 'tts-'));
  const file = join(dir, 'a.mp3');
  try {
    await writeFile(file, audio);
    const { stdout } = await run('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=nw=1:nk=1',
      file,
    ]);
    return Math.round(Number(stdout.trim()) * 1000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};

/** Narração com ElevenLabs (decisão 57), com a chave e a voz que você escolher (decisão 48). */
export class ElevenLabsNarration implements NarrationPort {
  constructor(
    private readonly apiKey: string,
    private readonly model = 'eleven_multilingual_v2',
  ) {}

  async synthesize(input: {
    text: string;
    language: string;
    voiceId: string;
  }): Promise<{ audio: Buffer; durationMs: number }> {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(input.voiceId)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': this.apiKey,
          'content-type': 'application/json',
          accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: input.text,
          model_id: this.model,
          language_code: input.language.slice(0, 2),
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
      },
    );
    if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const audio = Buffer.from(await res.arrayBuffer());
    return { audio, durationMs: await probeMs(audio) };
  }
}
