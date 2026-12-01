import { NATIONAL_MODEL } from '../shared/competition-catalog.js';
import { nationalHistory } from './national-history.js';
import { competitions, teamKey } from '../shared/competitions.js';
import type { HistoricalMatch, GoalModel } from '../shared/types.js';
import { importHistory } from './importer.js';

interface UefaMatch {
  id: string; status: string; seasonYear: string | number;
  homeTeam: { internationalName: string }; awayTeam: { internationalName: string };
  kickOffTime: { dateTime: string }; fullTimeAt?: string;
  score?: { regular?: { home: number; away: number } };
}

export function championsResults(text: string, startYear: number): HistoricalMatch[] {
  const fixtures: UefaMatch[] = JSON.parse(text);
  const rows: HistoricalMatch[] = [];
  for (const match of fixtures) {
    const goals = match.score?.regular;
    if (match.status !== 'FINISHED' || Number(match.seasonYear) !== startYear+1 || !goals || !Number.isInteger(goals.home) || !Number.isInteger(goals.away)) continue;
    const date = new Date(match.kickOffTime.dateTime).toISOString();
    rows.push({ id: String(match.id), home: match.homeTeam.internationalName, away: match.awayTeam.internationalName,
      date, availableAt: new Date(Date.parse(date)+6*3600000).toISOString(), homeGoals: goals.home, awayGoals: goals.away });
  }
  return rows;
}

export async function downloadHistory(id: string, now = new Date()) {
  if (id === NATIONAL_MODEL) return nationalHistory(now, championsResults);
  const competition = competitions.find(c => c.id === id);
  if (!competition) throw new Error('Competición desconocida.');
  const latest = now.getUTCFullYear() - Number(now.getUTCMonth() < 6);
  const warnings: string[] = [];
  const seasons = await Promise.all([latest-3, latest-2, latest-1, latest].map(async year => {
    const end = String(year+1).slice(-2);
    const url = competition.code
      ? `https://football-data.co.uk/mmz4281/${String(year).slice(-2)}${end}/${competition.code}.csv`
      : `https://match.uefa.com/v5/matches?competitionId=1&seasonYear=${year+1}&limit=500&offset=0`;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error('HTTP '+response.status);
      const content = await response.text();
      const rows = competition.code ? importHistory(content, id).matches : championsResults(content, year);
      if (!rows.length) throw new Error('sin resultados terminados');
      return rows;
    } catch (error) {
      warnings.push(`${year}/${end}: ${(error as Error).message}`);
      return [];
    }
  }));
  const matches = [...new Map(seasons.flat().filter(r => Date.parse(r.availableAt) < now.getTime()).map(r => [r.id,r])).values()];
  if (matches.length < 180) throw new Error('Histórico disponible insuficiente ('+matches.length+' partidos). '+warnings.join(' · '));
  return { matches, warnings, source: competition.code ? 'Football-Data' : 'UEFA' };
}

// Solo nombres alternativos conocidos o un único nombre equivalente al retirar las siglas del club.
const equivalents: Record<string,string[]> = {
  "levante ud": ["levante"],
  "racing santander": ["santander"],
  "real betis seville": ["betis"],
  "rayo vallecano": ["vallecano"],
  "deportivo alaves": ["alaves"],
  "ca osasuna": ["osasuna"],
  "rc deportivo de a coruna": ["la coruna"],
  "rc celta de vigo": ["celta"],
  "real sociedad san sebastian": ["sociedad"],
  "espanyol barcelona": ["espanol"],
  "nottingham forest": ["nott'm forest"],
  "leeds united": ["leeds"],
  "coventry city": ["coventry"],
  "ipswich town": ["ipswich"],
  "brighton & hove albion": ["brighton"],
  "newcastle united": ["newcastle"],
  "hull city": ["hull"],
  "fsv mainz": ["mainz"],
  "hamburger sv": ["hamburg"],
  "1. fc cologne": ["fc koln"],
  "sv 07 elversberg": ["elversberg"],
  "sc paderborn 07": ["paderborn"],
  "vfb stuttgart": ["stuttgart"],
  "eintracht frankfurt": ["ein frankfurt"],
  "sc freiburg": ["freiburg"],
  "tsg hoffenheim": ["hoffenheim"],
  "borussia dortmund": ["dortmund"],
  "bayer leverkusen": ["leverkusen"],
  "frosinone calcio": ["frosinone"],
  "parma calcio": ["parma"],
  "lazio rome": ["lazio"],
  "inter milano": ["inter"],
  "genoa cfc": ["genoa"],
  "udinese calcio": ["udinese"],
  "acf fiorentina": ["fiorentina"],
  "sassuolo calcio": ["sassuolo"],
  "como 1907": ["como"],
  "juventus turin": ["juventus"],
  "us lecce": ["lecce"],
  "cagliari calcio": ["cagliari"],
  "stade brest 29": ["brest"],
  "angers sco": ["angers"],
  "racing club de lens": ["lens"],
  "strasbourg alsace": ["strasbourg"],
  "ogc nice": ["nice"],
  "estac troyes": ["troyes"],
  "aj auxerre": ["auxerre"],
  "olympique marseille": ["marseille"],
  "stade rennais fc": ["rennes"],
  "olympique lyon": ["lyon"],
  'sabah masazir':['sabah'], 'fc shakhtar donetsk':['shakhtar'], 'fenerbahce istanbul':['fenerbahçe'],
  'viking fk':['viking'], 'slavia prague':['slavia praha'],
  'werder bremen':['werder bremen','bremen'], 'borussia monchengladbach':['m\'gladbach','borussia mönchengladbach'],
  'sporting cp':['sporting clube de portugal'], 'bayern munich':['fc bayern münchen','bayern münchen'],
  'manchester united':['man united','manchester united fc','man utd'], 'manchester city':['man city'],
  'inter milan':['inter','fc internazionale milano'], 'paris saint-germain':['paris sg','paris'],
  'athletic bilbao':['ath bilbao'], 'atletico madrid':['ath madrid','club atlético de madrid','atleti'],
  'real sociedad':['sociedad'], 'tottenham hotspur':['tottenham'], 'as roma':['roma'],
  'bologna fc':['bologna fc 1909','bologna'], 'venezia fc':['venezia']
};
const stripClub = (s: string) => teamKey(s).split(' ').filter(w => !['fc','cf','afc','ac','as','ssc','osc','bc'].includes(w)).join(' ');
export function historicalTeam(name: string, model: GoalModel, aliases: Record<string,string>) {
  const key = teamKey(name);
  if (Object.hasOwn(aliases,key)) return aliases[key];
  if (Object.hasOwn(model.teamCounts,key)) return key;
  const alternatives = Object.hasOwn(equivalents,key) ? equivalents[key] : [];
  for (const candidate of alternatives) {
    if (Object.hasOwn(model.teamCounts, teamKey(candidate))) return teamKey(candidate);
  }
  const variants = [key,...(Object.hasOwn(equivalents,key) ? equivalents[key] : [])].map(stripClub);
  const matches = Object.keys(model.teamCounts).filter(candidate => variants.includes(stripClub(candidate)));
  return matches.length === 1 ? matches[0] : name;
}
