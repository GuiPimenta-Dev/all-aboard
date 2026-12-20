import { z } from 'zod';
import type { LlmTask } from '@onboarded/domain';
import { fill, loadPrompt } from '../prompt.js';

export const PlanScenesInput = z.object({
  organization: z.string(),
  language: z.string(),
  catalog: z.string(),
  script: z.string(),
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
      previous: i.previous
        ? `\nCenas da versão anterior deste Capítulo. Quando uma Cena narra afirmações que não mudaram, repita-a exatamente igual (tipo, dados e narração), para o render ser reaproveitado:\n${i.previous}\n`
        : '',
    }),
};

// ------------------------------------------------------------ extract-brand (decisão 36)

/** Sinais lidos do site sem LLM (readBrandSignals, em @onboarded/fontes). */
export const ExtractBrandInput = z.object({
  organization: z.string(),
  website: z.string(),
  signals: z.object({
    themeColor: z.string().nullable(),
    colors: z.array(z.tuple([z.string(), z.number()])),
    variables: z.array(z.tuple([z.string(), z.string()])),
    fonts: z.array(z.tuple([z.string(), z.number()])),
    logos: z.array(z.object({ url: z.string(), from: z.string() })),
    logoColors: z.array(z.string()),
  }),
});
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
  input: ExtractBrandInput,
  output: ExtractBrandOutput,
  render: ({ organization, website, signals: g }) =>
    fill(brandPrompt.template, {
      organization,
      website,
      themeColor: g.themeColor ?? '(nenhuma)',
      logoColors: g.logoColors.join(', ') || '(nenhuma)',
      variables: g.variables.map(([n, c]) => `${n}: ${c}`).join('\n') || '(nenhuma)',
      colors: g.colors.map(([c, n]) => `${c} (${n}x)`).join(', ') || '(nenhuma)',
      fonts: g.fonts.map(([f, n]) => `${f} (${n}x)`).join(', ') || '(nenhuma)',
      logos: g.logos.map((l) => `${l.url} (${l.from})`).join('\n') || '(nenhum)',
    }),
};
