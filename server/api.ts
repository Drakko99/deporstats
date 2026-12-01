import { downloadHistory, historicalTeam } from './history-sync.js';
import { authorize } from './auth.js';
import type { Analysis, Fixture, ModelArtifact, Quote } from '../shared/types.js';
import { teamKey } from '../shared/competitions.js';
import { catalogFromFixtures, modelForCompetition, modelGroups, NATIONAL_MODEL } from '../shared/competition-catalog.js';
import { countryName } from './national-history.js';
import nationalReference from './reference/national.json' with { type: 'json' };
import { opportunities, RECOMMENDED_PROBABILITY, RECOMMENDED_VALUE } from '../shared/comparisons.js';
import { predict } from './model.js';
import { importHistory } from './importer.js';
import { trainAndEvaluate } from './evaluation.js';
import { getFixtures, getOdds, calendarOdds } from './providers/oddspapi.js';
import { read, write, type Environment } from './store.js';

import referenceModels from './reference/models.json' with { type: 'json' };
const reference = { ...referenceModels, [NATIONAL_MODEL]: nationalReference } as unknown as Record<string,ModelArtifact>;
async function loadModel(env: Environment, competition: string) {
  return await read<ModelArtifact>(env, artifactKey(competition)) ?? reference[competition] ?? null;
}
const artifactKey = (competition: string) => `models/${encodeURIComponent(competition)}.json`;
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
function validCompetition(value: unknown): string { if (typeof value !== 'string' || !modelGroups.some(c => c.id === value)) throw new Error('Competición no válida.'); return value; }
async function body(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new Error('Se requiere JSON.');
  if (Number(request.headers.get('content-length')) > 3_300_000) throw new Error('La petición supera el límite.');
  const text = await request.text(); if (new TextEncoder().encode(text).length > 3_300_000) throw new Error('La petición supera el límite.');
  return JSON.parse(text);
}
async function analyze(env: Environment, fixture: Fixture, fetchQuotes: boolean, artifact: ModelArtifact | null, batchQuotes?: Quote[]): Promise<Analysis> {
  const messages: string[] = [];
  let prediction: Analysis['prediction'] = null;
  if (artifact) {
    const international = artifact.competition === NATIONAL_MODEL;
    const team = (name: string) => historicalTeam(Object.hasOwn(artifact.aliases, teamKey(name)) ? name : international ? countryName(name) : name, artifact.model, artifact.aliases);
    if (Date.parse(artifact.model.asOf) >= Date.parse(fixture.startsAt)) messages.push('El modelo no es anterior al partido. No se calcula un pronóstico retrospectivo.');
    else {
      try { prediction = predict(artifact.model, team(fixture.home), team(fixture.away), true, true); messages.push(...prediction.warnings); } catch (e) { messages.push((e as Error).message); }
      if (Date.now() - Date.parse(artifact.model.lastResultAt) > 60 * 86400000) messages.push('Histórico desactualizado: el último resultado tiene más de 60 días.');
      if (artifact.evaluation.testMatches < 150) messages.push('Evaluación limitada: menos de 150 partidos de prueba.');
      if (artifact.evaluation.logLoss >= artifact.evaluation.baselineLogLoss) messages.push('El modelo no supera la referencia de liga en la prueba reservada.');
    }
  } else messages.push('Esta competición tiene cobertura de cuotas de la casa. Aún no dispone de un histórico compatible para calcular el modelo.');
  let quotes: Quote[] = [];
  try { quotes = fetchQuotes ? await getOdds(env, fixture) : batchQuotes ?? await read<Quote[]>(env, `quotes/${fixture.id}.json`) ?? []; } catch (e) { messages.push((e as Error).message); }
  quotes = quotes.filter(q => Date.now() - Date.parse(q.retrievedAt) < 10 * 60000 && Date.now() >= Date.parse(q.retrievedAt));
  if (!quotes.length) messages.push('Sin cuotas vigentes: abre o actualiza el detalle para consultar Winamax.');
  return { fixture, prediction, quotes, comparisonEligible: Boolean(prediction && !messages.length), modelInfo: artifact ? { sampleSize: artifact.model.sampleSize, effectiveSampleSize: artifact.model.effectiveSampleSize, lastResultAt: artifact.model.lastResultAt, options: artifact.model.options, evaluated: artifact.evaluation.testMatches } : null, messages };
}
/** API compartida por Node local/producción y Vercel Functions. */
export async function handleApi(request: Request, env: Environment): Promise<Response> {
  const url = new URL(request.url);
  try {
    const authorization = await authorize(request, env);
    if (authorization) return authorization;
    if (request.method !== 'GET') {
      const origin = request.headers.get('origin'); if (origin && origin !== url.origin) return json({ error: 'Origen no permitido.' }, 403);
      if (request.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'Origen no permitido.' }, 403);
    }
    if (url.searchParams.get('mode') === 'demo') return json({ error: 'La demostración se ha retirado. Abre el calendario de partidos reales.' }, 410);
    if (url.pathname === '/api/status') return json({ oddsConfigured: Boolean(env.ODDSPAPI_API_KEY), storageConfigured: Boolean(env.BUCKET), version: '0.6.0' });
    if (url.pathname === '/api/fixtures' && request.method === 'GET') {
      const calendar = await getFixtures(env);
      const tournaments = catalogFromFixtures(calendar);
      const added = new Set(url.searchParams.getAll('add')), hidden = new Set(url.searchParams.getAll('hide'));
      const active = new Set(tournaments.filter(t => (t.model || added.has(t.id)) && !hidden.has(t.id)).map(t => t.id));
      const fixtures = calendar.filter(f => active.has(f.competition));
      const batch = await calendarOdds(env, fixtures);
      const models = new Map<string, ModelArtifact | null>();
      const analyses: Analysis[] = [];
      for (const fixture of fixtures) {
        const key = modelForCompetition(fixture.competition);
        if (key && !models.has(key)) models.set(key, await loadModel(env, key));
        const a = await analyze(env, fixture, false, key ? models.get(key) ?? null : null, batch.byFixture.get(fixture.id));
        if (!a.quotes.length && batch.warnings.length) a.messages.push(...batch.warnings);
        // El panel usa una selección por encuentro. Dos candidatas por umbral permiten
        // retirar la recomendada sin perder la siguiente destacada. El detalle conserva todas.
        const ranked = opportunities([a]);
        const keep = new Set(['home','draw','away']);
        for (const minimum of [0,0.5,0.6,0.7]) {
          ranked.filter(o => o.market.probability >= minimum).slice(0,2).forEach(o => keep.add(o.market.key));
        }
        const recommended = ranked.filter(o => o.market.probability >= RECOMMENDED_PROBABILITY && o.ev >= RECOMMENDED_VALUE)
          .sort((a,b) => b.market.probability-a.market.probability || b.ev-a.ev)[0];
        if (recommended) keep.add(recommended.market.key);
        if (a.prediction) a.prediction = { ...a.prediction, matrix: [], markets: a.prediction.markets.filter(m => keep.has(m.key)) };
        a.quotedSelections = a.quotes.length;
        a.quotes = a.quotes.filter(q => keep.has(q.marketKey));
        analyses.push(a);
      }
      return json({ analyses, tournaments, total: fixtures.length, warnings: batch.warnings });
    }
    if (url.pathname === '/api/analysis' && request.method === 'GET') {
      const id = url.searchParams.get('id'); const fixtures = await getFixtures(env);
      const fixture = fixtures.find(f => f.id === id); if (!fixture) return json({ error: 'Partido no disponible o ya iniciado.' }, 404);
      const group = modelForCompetition(fixture.competition);
      return json(await analyze(env, fixture, true, group ? await loadModel(env, group) : null));
    }
    if (url.pathname === '/api/models' && request.method === 'GET') {
      const models: ModelArtifact[] = []; for (const c of modelGroups) { const model = await loadModel(env, c.id); if (model) models.push(model); } return json(models);
    }
    if (['/api/train','/api/sync-history'].includes(url.pathname) && request.method === 'POST') {
      const input = await body(request), competition = validCompetition(input.competition);
      const automatic = url.pathname === '/api/sync-history';
      if (!automatic && typeof input.text !== 'string') throw new Error('Selecciona un archivo CSV o JSON.');
      const remote = automatic ? await downloadHistory(competition) : null;
      const source = remote?.source ?? (typeof input.filename === 'string' ? input.filename.slice(0, 150) : 'Importación manual');
      const imported = remote ? { ...remote, skipped: 0 } : importHistory(input.text as string, competition), now = new Date().toISOString();
      const prior = await loadModel(env, competition);
      if (remote?.warnings.length && prior && imported.matches.length < prior.model.sampleSize) {
        throw new Error('Descarga parcial. Se conserva el modelo con mayor cobertura. '+remote.warnings.join(' · '));
      }
      if (automatic && prior && imported.matches.every(row => row.availableAt < prior.model.lastResultAt)) {
        throw new Error('Las descargas solo cubren fechas anteriores al modelo guardado. Se conserva el modelo actual.');
      }
      const artifact = trainAndEvaluate(imported.matches, competition, now, source);
      artifact.aliases = prior?.aliases ?? {};
      await write(env, `history/${encodeURIComponent(competition)}.json`, imported.matches);
      await write(env, artifactKey(competition), artifact);
      return json({ artifact, skipped: imported.skipped, warnings: imported.warnings });
    }
    if (url.pathname === '/api/aliases' && request.method === 'POST') {
      const input = await body(request), competition = validCompetition(input.competition);
      const artifact = structuredClone(await loadModel(env, competition)); if (!artifact) throw new Error('Entrena primero el modelo.');
      if (typeof input.providerName !== 'string' || input.providerName.length > 100 || !input.providerName.trim() || typeof input.trainingName !== 'string' || !Object.hasOwn(artifact.model.teamCounts, teamKey(input.trainingName))) throw new Error('Selecciona un equipo válido del histórico.');
      artifact.aliases[teamKey(input.providerName)] = teamKey(input.trainingName); await write(env, artifactKey(competition), artifact); return json(artifact);
    }
    return json({ error: 'Ruta no encontrada.' }, 404);
  } catch (e) { return json({ error: (e as Error).message || 'No se pudo completar la operación.' }, 400); }
}
