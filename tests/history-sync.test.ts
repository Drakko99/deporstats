import assert from 'node:assert/strict';
import { test } from 'node:test';
import { championsResults, historicalTeam } from '../server/history-sync';
import { handleApi } from '../server/api';
import type { ModelArtifact } from '../shared/types';

test('Champions guarda el resultado de los 90 minutos y excluye partidos pendientes', () => {
  const fixture = {
    id: '123', status: 'FINISHED', seasonYear: 2026,
    homeTeam: { internationalName: 'Roma' }, awayTeam: { internationalName: 'Paris' },
    kickOffTime: { dateTime: '2026-04-06T19:00:00Z' },
    score: { regular: { home: 2, away: 2 }, total: { home: 3, away: 2 } }
  };
  const rows = championsResults(JSON.stringify([fixture, { ...fixture, status: 'LIVE' }, { ...fixture, seasonYear: 2025 }]), 2025);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].homeGoals, 2);
  assert.equal(rows[0].awayGoals, 2);
  assert.ok(Date.parse(rows[0].availableAt) > Date.parse(rows[0].date));
});

test('Una instalación vacía ya ofrece modelos reales para los siete grupos de entrenamiento', async () => {
  const response = await handleApi(new Request('http://localhost/api/models'), {});
  assert.equal(response.status, 200);
  const models = await response.json() as ModelArtifact[];
  assert.equal(models.length, 7);
  assert.ok(models.every(artifact => artifact.model.sampleSize >= 180 && artifact.evaluation.testMatches > 0));
  const league = models.find(artifact => artifact.competition === 'france:ligue-1')!;
  assert.equal(historicalTeam('Paris Saint-Germain', league.model, {}), 'paris sg');
  assert.equal(historicalTeam('Paris FC', league.model, {}), 'paris fc');
});
