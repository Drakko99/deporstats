import { teamKey } from '../shared/competitions.js';
import type { HistoricalMatch } from '../shared/types.js';

interface NationalGame {
  date: string; team1: string; team2: string; score?: {ft?: number[]};
}
const canonical: Record<string,string> = Object.fromEntries(Object.entries({
  'Czech Republic':'Czechia', 'Turkiye':'Turkey', 'Bosnia & Herzegovina':'Bosnia and Herzegovina', 'Congo DR':'DR Congo', 'Côte d’Ivoire':'Ivory Coast', "Côte d'Ivoire":'Ivory Coast', 'IR Iran':'Iran', 'Korea Republic':'South Korea',
  'USA':'United States', 'United States of America':'United States', 'Cape Verde Islands':'Cape Verde',
  'Korea DPR':'North Korea', 'Republic of Ireland':'Ireland', 'Bosnia-Herzegovina':'Bosnia and Herzegovina'
}).map(([alias,name]) => [teamKey(alias),name]));
export function countryName(name: string) { const key = teamKey(name); return Object.hasOwn(canonical,key) ? canonical[key] : name; }

export function worldCupResults(text: string): HistoricalMatch[] {
  const data = JSON.parse(text) as {matches: NationalGame[]};
  return data.matches.flatMap(game => {
    const goals = game.score?.ft;
    if (!goals || goals.length !== 2 || !goals.every(n => Number.isInteger(n) && n >= 0)) return [];
    const date = new Date(game.date+'T00:00:00Z').toISOString();
    return [{id:'wc:'+game.date+':'+game.team1+':'+game.team2, date, home:countryName(game.team1), away:countryName(game.team2),
      availableAt:new Date(Date.parse(date)+36*3600000).toISOString(), homeGoals:goals[0], awayGoals:goals[1]}];
  });
}
type ParseUefa = (text: string, startYear: number) => HistoricalMatch[];
export async function nationalHistory(now: Date, parseUefa: ParseUefa) {
  const year = now.getUTCFullYear();
  const lastWorld = year - (year-2022)%4;
  const lastEuro = year - (year-2024+4)%4;
  const nations = year + (year%2 === 0 ? 1 : 0);
  const sources: { title: string; url: string; parse: (text: string) => HistoricalMatch[] }[] = [];
  for (const edition of [lastWorld-8,lastWorld-4,lastWorld]) {
    sources.push({ title:'Mundial '+edition, url:'https://raw.githubusercontent.com/openfootball/worldcup.json/master/'+edition+'/worldcup.json', parse:worldCupResults });
  }
  for (const [comp, title, editions] of [
    [3,'Eurocopa',[lastEuro-4,lastEuro,lastEuro+4]], [2014,'Nations League',[nations-6,nations-4,nations-2,nations]]
  ] as const) {
    for (const edition of editions) {
      sources.push({ title:title+' '+edition, url:'https://match.uefa.com/v5/matches?competitionId='+comp+'&seasonYear='+edition+'&limit=500&offset=0',
        parse: text => parseUefa(text, edition-1).map(r => ({...r, id:'uefa:'+r.id, home:countryName(r.home), away:countryName(r.away)})) });
    }
  }
  const warnings: string[] = [];
  const matches: HistoricalMatch[] = [];
  // Limita el número de ficheros grandes en memoria mientras se descargan las ediciones.
  for (let i=0; i<sources.length; i+=3) {
    const batches = await Promise.all(sources.slice(i,i+3).map(async source => {
      try {
        const response = await fetch(source.url, {signal:AbortSignal.timeout(8500)});
        if (!response.ok) throw new Error('HTTP '+response.status);
        return source.parse(await response.text());
      } catch (e) { warnings.push(source.title+' · '+(e as Error).message); return []; }
    }));
    for (const batch of batches) matches.push(...batch);
  }
  const available = [...new Map(matches.filter(m=>Date.parse(m.availableAt)<now.getTime()).map(m=>[m.id,m])).values()];
  if (available.length < 180) throw new Error('Histórico internacional insuficiente. '+warnings.join(' · '));
  return { matches:available, warnings, source:'Selecciones masculinas · UEFA y OpenFootball' };
}
