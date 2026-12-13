import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);

export const probeDurationMs = async (path: string): Promise<number> => {
  const { stdout } = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=nw=1:nk=1',
    path,
  ]);
  return Math.round(Number(stdout.trim()) * 1000);
};

/** Junta vídeo mudo e narração; sem narração, põe trilha silenciosa (para a montagem ser uniforme). */
export const muxAudio = async (
  videoPath: string,
  audioPath: string | null,
  out: string,
): Promise<void> => {
  const audioIn = audioPath
    ? ['-i', audioPath]
    : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'];
  await run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    videoPath,
    ...audioIn,
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-b:a',
    '160k',
    '-af',
    'apad',
    '-shortest',
    out,
  ]);
};

/** Montagem do vídeo: todas as Cenas têm o mesmo formato, então dá para juntar sem recodificar. */
export const concatVideos = async (
  paths: string[],
  listPath: string,
  out: string,
): Promise<void> => {
  await writeFile(listPath, paths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  await run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    listPath,
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    out,
  ]);
};
