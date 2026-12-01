import { competitions } from './competitions.js';
import type { Fixture } from './types.js';

export const NATIONAL_MODEL = 'national:men';
export const modelGroups = [...competitions, { id: NATIONAL_MODEL, name: 'Selecciones absolutas masculinas' }];
export interface Tournament {
  id: string;
  name: string;
  country: string;
  color: string;
  count: number;
  model: string | null;
}

// Se exige una categoría de selecciones y una familia inequívoca de torneos absolutos.
const seniorTournament = /^(?:(?:fifa-)?world-(?:cup|championship)|(?:uefa-)?(?:euro(?:pean-championship)?(?:-20\d\d)?|nations-league)|(?:conmebol-)?copa-america|africa-cup-of-nations|afc-asian-cup|concacaf-(?:gold-cup|nations-league))(?:-(?:qualifiers?|qualifications?|qualifying)(?:-(?:uefa|afc|caf|concacaf|conmebol|ofc|europe|asia|africa|south-america|north-america|oceania))?)?$/;
export function modelForCompetition(id: string): string | null {
  if (competitions.some(c => c.id === id)) return id;
  const [category, tournament] = id.split(':');
  if (['international','world','europe','south-america','africa','asia','north-central-america-and-caribbean'].includes(category) && seniorTournament.test(tournament)) return NATIONAL_MODEL;
  return null;
}
export function catalogFromFixtures(fixtures: Fixture[]): Tournament[] {
  const groups = new Map<string,Tournament>();
  for (const f of fixtures) {
    const found = groups.get(f.competition);
    if (found) { found.count++; continue; }
    const known = competitions.find(c => c.id === f.competition);
    groups.set(f.competition, { id: f.competition, name: known?.name ?? f.competitionName,
      country: known?.country ?? f.categoryName ?? f.competition.split(':')[0].replaceAll('-', ' '),
      color: known?.color ?? '#9ee5d5', model: modelForCompetition(f.competition), count: 1 });
  }
  return [...groups.values()].sort((a,b) => Number(Boolean(b.model))-Number(Boolean(a.model)) || a.name.localeCompare(b.name,'es') || a.country.localeCompare(b.country,'es'));
}
