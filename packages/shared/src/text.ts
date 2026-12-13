import { createHash } from 'node:crypto';

export const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');

/**
 * A ingestão nunca guarda segredos (decisão 80). Arquivos de segredo são pulados
 * e valores que parecem chaves viram [removido].
 */
export const SECRET_FILE_PATTERNS: RegExp[] = [
  /(^|\/)\.env(\..*)?$/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.pypirc$/i,
  /(^|\/)id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /\.(pem|key|p12|pfx|jks|keystore|crt|cer)$/i,
  /(^|\/)credentials(\.json)?$/i,
  /(^|\/)secrets?\.(ya?ml|json|toml)$/i,
  /(^|\/)\.git-credentials$/i,
  /(^|\/)terraform\.tfstate(\.backup)?$/i,
];

export const isSecretFile = (path: string): boolean =>
  SECRET_FILE_PATTERNS.some((r) => r.test(path) && !/\.(example|sample|template)$/i.test(path));

const SECRET_VALUE_PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\bAKIA[0-9A-Z]{16}\b/g, // AWS access key
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g, // GitHub
  /\bgithub_pat_[A-Za-z0-9_]{40,}\b/g,
  /\bglpat-[A-Za-z0-9_-]{20,}\b/g, // GitLab
  /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g, // Slack
  /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}\b/g, // Anthropic / OpenAI
  /\bAIza[0-9A-Za-z_-]{35}\b/g, // Google
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, // JWT
  /\b[a-z]+:\/\/[^\s:@/]+:[^\s@/]+@/gi, // credenciais em URL
];

const ASSIGNMENT =
  /((?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret)["']?\s*[:=]\s*)(["']?)([^\s"'`,;]{8,})\2/gi;

export const REDACTED = '[removido]';

export const redactSecrets = (text: string): string => {
  let out = text;
  for (const r of SECRET_VALUE_PATTERNS) out = out.replace(r, REDACTED);
  out = out.replace(ASSIGNMENT, (_m, pre: string, q: string, value: string) =>
    /^(process\.env|env\.|\$\{|<|os\.environ|getenv|config\.|settings\.)/i.test(value)
      ? `${pre}${q}${value}${q}`
      : `${pre}${q}${REDACTED}${q}`,
  );
  return out;
};

export const truncate = (s: string, max: number): string =>
  s.length <= max ? s : `${s.slice(0, max)}…`;
