import { execFile } from 'node:child_process';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export interface CheckoutOptions {
  cloneUrl: string;
  dir: string;
  branch?: string;
  /** Cabeçalho Authorization enviado só para o git; o token nunca vai para a URL nem para o disco. */
  authHeader?: string;
}

const git = async (args: string[], cwd: string, authHeader?: string): Promise<string> => {
  const full = authHeader ? ['-c', `http.extraHeader=Authorization: ${authHeader}`, ...args] : args;
  const { stdout } = await run('git', full, {
    cwd,
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  return stdout;
};

/** Clona (raso) ou atualiza o repositório e devolve o sha do commit varrido. */
export const checkout = async (o: CheckoutOptions): Promise<{ sha: string; branch: string }> => {
  if (!existsSync(join(o.dir, '.git'))) {
    await mkdir(o.dir, { recursive: true });
    await git(
      [
        'clone',
        '--depth',
        '1',
        '--no-tags',
        ...(o.branch ? ['--branch', o.branch] : []),
        o.cloneUrl,
        '.',
      ],
      o.dir,
      o.authHeader,
    );
  } else {
    const branch = o.branch ?? (await git(['rev-parse', '--abbrev-ref', 'HEAD'], o.dir)).trim();
    await git(['fetch', '--depth', '1', '--no-tags', 'origin', branch], o.dir, o.authHeader);
    await git(['reset', '--hard', 'FETCH_HEAD'], o.dir);
    await git(['clean', '-fdx'], o.dir);
  }
  const sha = (await git(['rev-parse', 'HEAD'], o.dir)).trim();
  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'], o.dir)).trim();
  return { sha, branch };
};

export const listFiles = async (dir: string): Promise<string[]> =>
  (await git(['ls-files', '-z'], dir)).split('\0').filter(Boolean);

export const readTextFile = async (
  dir: string,
  path: string,
  maxBytes: number,
): Promise<string | null> => {
  const full = join(dir, path);
  const st = await stat(full).catch(() => null);
  if (!st?.isFile() || st.size > maxBytes || st.size === 0) return null;
  const buf = await readFile(full);
  // Binário: tem byte nulo nos primeiros 8 KB.
  if (buf.subarray(0, 8192).includes(0)) return null;
  return buf.toString('utf8');
};
