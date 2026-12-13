import { z } from 'zod';
import type { LlmTask } from '@onboarded/domain';
import { fill, loadPrompt } from '../prompt.js';

export const PlanScenesInput = z.object({
  organization: z.string(),
  language: z.string(),
  catalog: z.string(),
  script: z.string(),
  snippets: z.array(z.object({ id: z.string(), locator: z.string(), text: z.string() })),
  /** Cenas da versão anterior, para manter iguais as que não mudaram (e reaproveitar o render). */
  previous: z.string().nullable().default(null),
});

export const PlanScenesOutput = z.object({
  scenes: z
    .array(
      z.object({
        section: z.enum([
          'why_it_matters',
          'concept',
          'in_practice',
          'common_mistakes',
          'what_to_say',
        ]),
        type: z.string(),
        data: z.record(z.string(), z.unknown()),
        narration: z.string().min(1),
        claimIds: z.array(z.string()),
      }),
    )
    .min(1),
});

const p = loadPrompt('plan-scenes');
export const planScenesTask: LlmTask<
  z.input<typeof PlanScenesInput>,
  z.infer<typeof PlanScenesOutput>,
  z.infer<typeof PlanScenesInput>
> = {
  name: 'plan-scenes',
  version: p.version,
  tier: 'strong',
  input: PlanScenesInput,
  output: PlanScenesOutput,
  render: (i) =>
    fill(p.template, {
      organization: i.organization,
      language: i.language,
      catalog: i.catalog,
      script: i.script,
      snippets:
        i.snippets.map((s) => `<trecho local="${s.locator}">\n${s.text}\n</trecho>`).join('\n\n') ||
        '(nenhum)',
      previous: i.previous
        ? `\nCenas da versão anterior deste Capítulo. Quando uma Cena narra afirmações que não mudaram, repita-a exatamente igual (tipo, dados e narração), para o render ser reaproveitado:\n${i.previous}\n`
        : '',
    }),
};

// ------------------------------------------------------------ extract-brand (decisão 36)

export const ExtractBrandInput = z.object({ organization: z.string(), website: z.string() });
export const ExtractBrandOutput = z.object({
  primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  background: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  surface: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  text: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  muted: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  fontFamily: z.string(),
  logoUrl: z.string().nullable(),
});

const brandPrompt = loadPrompt('extract-brand');
export const extractBrandTask: LlmTask<
  z.input<typeof ExtractBrandInput>,
  z.infer<typeof ExtractBrandOutput>,
  z.infer<typeof ExtractBrandInput>
> = {
  name: 'extract-brand',
  version: brandPrompt.version,
  tier: 'fast',
  tools: ['WebFetch'],
  input: ExtractBrandInput,
  output: ExtractBrandOutput,
  render: (i) => fill(brandPrompt.template, { organization: i.organization, website: i.website }),
};
