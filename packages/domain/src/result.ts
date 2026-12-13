/** Erros esperados são valores, não exceções (decisão 73). */
export type Result<T, E = DomainError> = { ok: true; value: T } | { ok: false; error: E };

export interface DomainError {
  code: string;
  message: string;
  cause?: unknown;
}

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E = DomainError>(error: E): Result<never, E> => ({ ok: false, error });
export const domainError = (code: string, message: string, cause?: unknown): DomainError => ({
  code,
  message,
  cause,
});
