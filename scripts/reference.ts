/** Regenera la referencia distribuida a partir de ficheros de temporada descargados. */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { competitions } from '../shared/competitions';
import { importHistory } from '../server/importer';
import { championsResults } from '../server/history-sync';
import { trainAndEvaluate } from '../server/evaluation';
import type { ModelArtifact } from '../shared/types';
import path from 'node:path';
const [directory, start, end] = process.argv.slice(2);
if (!directory || !start || !end) throw new Error('Indica carpeta de temporadas, año inicial y año final.');
const models: Record<string,ModelArtifact> = {};
for (const competition of competitions) {
  const rows = [], seasons = [];
  for (let year = Number(start); year <= Number(end); year++) {
    const file = path.join(directory, String(year).slice(-2)+String(year+1).slice(-2)+'-'+(competition.code || 'UEFA'));
    if (!existsSync(file)) continue;
    const text = readFileSync(file,'utf8');
    rows.push(...(competition.code ? importHistory(text,competition.id).matches : championsResults(text,year)));
    seasons.push(year);
  }
  const source = (competition.code ? 'Football-Data' : 'UEFA')+' '+seasons[0]+'–'+(Number(seasons.at(-1))+1);
  models[competition.id] = trainAndEvaluate(rows,competition.id,new Date().toISOString(),source);
  console.log(competition.name,models[competition.id].model.sampleSize,models[competition.id].model.lastResultAt);
}
writeFileSync('server/reference/models.json',JSON.stringify(models));
