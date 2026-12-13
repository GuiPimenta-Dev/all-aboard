import type { SourceConnector, SourceKind } from '@onboarded/domain';
import type { ConnectorContext } from './context.js';
import { AzureDevOpsConnector } from './azure-devops.js';
import { ConfluenceConnector } from './confluence.js';
import { GitHubConnector } from './github.js';
import { GitLabConnector } from './gitlab.js';
import { JiraConnector } from './jira.js';
import { LinearConnector } from './linear.js';

export type { ConnectorContext } from './context.js';
export { scanGitRepo, moduleKey, documentKey } from './git-repo.js';

export const createConnectors = (ctx: ConnectorContext): Map<SourceKind, SourceConnector> =>
  new Map<SourceKind, SourceConnector>([
    ['github', new GitHubConnector(ctx)],
    ['gitlab', new GitLabConnector(ctx)],
    ['azure_devops', new AzureDevOpsConnector(ctx)],
    ['jira', new JiraConnector(ctx)],
    ['linear', new LinearConnector(ctx)],
    ['confluence', new ConfluenceConnector(ctx)],
  ]);
