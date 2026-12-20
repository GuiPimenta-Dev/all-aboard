import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// Decisão 70: domain não depende de nada; grafo, fontes e llm só do domain (e shared);
// os apps ligam portas a adaptadores.
export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/drizzle/**', 'docs/**', 'demos/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['packages/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@onboarded/*', 'drizzle-orm*', 'bullmq', 'pg', 'fastify*'],
              message: 'O domain não depende de nada (decisão 70).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/{grafo,fontes,llm,pipeline}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@onboarded/grafo',
                '@onboarded/fontes',
                '@onboarded/llm',
                '@onboarded/api',
                '@onboarded/worker',
              ],
              message: 'Pacotes dependem só de @onboarded/domain e @onboarded/shared (decisão 70).',
            },
          ],
        },
      ],
    },
  },
);
