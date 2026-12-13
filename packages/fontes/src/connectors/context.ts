import type { Config, Env } from '@onboarded/shared';
import type { Logger } from '@onboarded/domain';

export interface ConnectorContext {
  env: Env;
  config: Config;
  logger: Logger;
}
