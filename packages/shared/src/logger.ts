import pino from 'pino';
import type { Logger } from '@onboarded/domain';

export const createLogger = (name: string, level = process.env.LOG_LEVEL ?? 'info'): Logger => {
  // Logs vão para o stderr: o stdout fica livre (ex.: MCP por stdio).
  const p = pino({ name, level }, pino.destination(2));
  return {
    info: (msg, data) => p.info(data ?? {}, msg),
    warn: (msg, data) => p.warn(data ?? {}, msg),
    error: (msg, data) => p.error(data ?? {}, msg),
    debug: (msg, data) => p.debug(data ?? {}, msg),
  };
};
