import { downloadHistory, historicalTeam } from './history-sync.js';
import { authorize } from './auth.js';
import type { Analysis, Fixture, ModelArtifact, Quote } from '../shared/types.js';
import { competitions, teamKey } from '../shared/competitions.js';
import { demoAnalysis, demoFixtures, demoHistory } from './demo.js';
import { predict } from './model.js';
import { importHistory } from './importer.js';
import { trainAndEvaluate } from './evaluation.js';
import { getFixtures, getOdds, calendarOdds } from './providers/oddspapi.js';
import { read, write, type Environment } from './store.js';

import referenceModels from './reference/models.json' with { type: 'json' };
const reference = referenceModels as unknown as Record<string,ModelArtifact>;
async function loadModel(env: Environment, competition: string) {
  return await read<ModelArtifact>(env, artifactKey(competition)) ?? reference[competition] ?? null;
}
const artifactKey = (competition: string) => `models/${encodeURIComponent(competition)}.json`;
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
function validCompetition(value: unknown): string { if (typeof value !== 'string' || !competitions.some(c => c.id === value)) throw new Error('Competición no válida.'); return value; }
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
    if (Date.parse(artifact.model.asOf) >= Date.parse(fixture.startsAt)) messages.push('El modelo no es anterior al partido. No se calcula un pronóstico retrospectivo.');
    else {
      try { prediction = predict(artifact.model, historicalTeam(fixture.home, artifact.model, artifact.aliases), historicalTeam(fixture.away, artifact.model, artifact.aliases), true, true); messages.push(...prediction.warnings); } catch (e) { messages.push((e as Error).message); }
      if (Date.now() - Date.parse(artifact.model.lastResultAt) > 60 * 86400000) messages.push('Histórico desactualizado: el último resultado tiene más de 60 días.');
      if (artifact.evaluation.testMatches < 150) messages.push('Evaluación limitada: menos de 150 partidos de prueba.');
      if (artifact.evaluation.logLoss >= artifact.evaluation.baselineLogLoss) messages.push('El modelo no supera la referencia de liga en la prueba reservada.');
    }
  } else messages.push('En Modelo, pulsa «Descargar y entrenar todas» para actualizar los históricos.');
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
    const isDemo = url.searchParams.get('mode') !== 'real';
    if (url.pathname === '/api/status') return json({ oddsConfigured: Boolean(env.ODDSPAPI_API_KEY), storageConfigured: Boolean(env.BUCKET), version: '0.5.0' });
    if (url.pathname === '/api/fixtures' && request.method === 'GET') {
      const fixtures = isDemo ? demoFixtures() : (await getFixtures(env)).filter(f => competitions.some(c => c.id === f.competition));
      const analyses: Analysis[] = [];
      const batch = isDemo ? null : await calendarOdds(env, fixtures);
      const models = new Map<string, ModelArtifact | null>();
      for (const fixture of fixtures) {
        if (!isDemo && !models.has(fixture.competition)) models.set(fixture.competition, await loadModel(env, fixture.competition));
        const a = isDemo ? demoAnalysis(fixture) : await analyze(env, fixture, false, models.get(fixture.competition) ?? null, batch?.byFixture.get(fixture.id));
        if (!isDemo && a.prediction) {
          const keep = new Set(['home','draw','away',...a.quotes.map(q => q.marketKey)]);
          a.prediction = { ...a.prediction, matrix: [], markets: a.prediction.markets.filter(m => keep.has(m.key)) };
        }
        if (!a.quotes.length && batch?.warnings.length) a.messages.push(...batch.warnings);
        if (a.prediction) a.quotes = a.quotes.map(({ label, group, ...price }) => price);
        analyses.push(a);
      }
      return json({ analyses, total: fixtures.length, warnings: batch?.warnings ?? [] });
    }
    if (url.pathname === '/api/analysis' && request.method === 'GET') {
      const id = url.searchParams.get('id'); const fixtures = isDemo ? demoFixtures() : await getFixtures(env);
      const fixture = fixtures.find(f => f.id === id); if (!fixture) return json({ error: 'Partido no disponible o ya iniciado.' }, 404);
      return json(isDemo ? demoAnalysis(fixture) : await analyze(env, fixture, true, await loadModel(env, fixture.competition)));
    }
    if (url.pathname === '/api/models' && request.method === 'GET') {
      const models: ModelArtifact[] = []; for (const c of competitions) { const model = await loadModel(env, c.id); if (model) models.push(model); } return json(models);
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
    if (url.pathname === '/api/demo-history' && request.method === 'GET') return json(demoHistory());
    return json({ error: 'Ruta no encontrada.' }, 404);
  } catch (e) { return json({ error: (e as Error).message || 'No se pudo completar la operación.' }, 400); }
}
