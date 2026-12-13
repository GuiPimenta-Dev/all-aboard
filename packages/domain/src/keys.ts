/** Chaves estáveis de nós. */
export const slugify = (s: string): string =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

export const conceptKey = (name: string): string => `concept:${slugify(name)}`;
export const teamKey = (name: string): string => `team:${name.toLowerCase().replace(/^@/, '')}`;
export const personKey = (login: string): string => `person:${login.toLowerCase()}`;
