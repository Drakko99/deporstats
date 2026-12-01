import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogFromFixtures, modelForCompetition, NATIONAL_MODEL } from '../shared/competition-catalog';
import { countryName, worldCupResults } from '../server/national-history';
import { handleApi } from '../server/api';
import type { Analysis } from '../shared/types';

test('La selección absoluta comparte modelo entre torneos y queda separada de clubes, mujeres y juveniles', () => {
  for (const id of ['international:world-cup','international:european-championship','international:uefa-nations-league','international:world-cup-qualification-uefa']) assert.equal(modelForCompetition(id),NATIONAL_MODEL);
  for (const id of ['international-clubs:world-cup','international:world-cup-u17','international:world-cup-women','international:womens-euro','spain:world-cup']) assert.equal(modelForCompetition(id),null);
  assert.equal(countryName('Turkiye'),countryName('Türkiye'));
  assert.equal(countryName('Bosnia & Herzegovina'),'Bosnia and Herzegovina');
});
test('El marcador internacional conserva los 90 minutos en una eliminatoria', () => {
  const match={date:'2022-12-18',team1:'Argentina',team2:'France',score:{ft:[2,2],et:[3,3],p:[4,2]}};
  const rows=worldCupResults(JSON.stringify({matches:[match,{...match,score:{}}]}));
  assert.equal(rows.length,1); assert.deepEqual([rows[0].homeGoals,rows[0].awayGoals],[2,2]);
});
test('Descubre torneos sin catálogo fijo, solicita precios solo de los activos y calcula el Mundial', async t => {
  const date=new Date(Date.now()+86400000).toISOString();
  const common={sportId:10,statusId:0,startTime:date,participant1Name:'Spain',participant2Name:'France'};
  const world={...common,fixtureId:'wc-1',tournamentId:16,categorySlug:'international',tournamentSlug:'world-cup',tournamentName:'World Cup'};
  const cup={...common,fixtureId:'new-1',tournamentId:88,categorySlug:'spain',tournamentSlug:'new-cup',tournamentName:'New Cup'};
  const oddsGroups:string[]=[];
  t.mock.method(globalThis,'fetch',async (url:URL) => {
    if(url.pathname.endsWith('/fixtures')) return Response.json([world,cup]);
    if(url.pathname.endsWith('/odds-by-tournaments')) oddsGroups.push(url.searchParams.get('tournamentIds')!);
    return Response.json([]);
  });
  const get=async(query:string) => {
    const r=await handleApi(new Request('http://localhost/api/fixtures'+query),{ODDSPAPI_API_KEY:'test'});
    assert.equal(r.status,200);
    return await r.json() as {tournaments: ReturnType<typeof catalogFromFixtures>; analyses:Analysis[]};
  };
  const initial=await get('');
  assert.equal(initial.tournaments.length,2);
  assert.equal(initial.analyses.length,1);
  assert.equal(initial.analyses[0].fixture.id,'wc-1');
  assert.ok(initial.analyses[0].prediction?.markets.some(m => m.key==='home' && m.fairOdds));
  const other=await get('?hide=international%3Aworld-cup&add=spain%3Anew-cup');
  assert.deepEqual(other.analyses.map(a=>[a.fixture.id,a.prediction]),[['new-1',null]]);
  assert.deepEqual(oddsGroups,['16','88']);
});
test('La aplicación abre con datos reales y ya no sirve el histórico ficticio', async () => {
  const get=(path:string) => handleApi(new Request('http://localhost/api/'+path),{});
  assert.equal((await get('fixtures?mode=demo')).status,410);
  assert.equal((await get('demo-history')).status,404);
  assert.match(await (await get('fixtures')).text(), /ODDSPAPI_API_KEY/);
});
