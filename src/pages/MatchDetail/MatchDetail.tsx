import { modelForCompetition, NATIONAL_MODEL } from '../../../shared/competition-catalog';
import { useEffect, useState } from 'react';
import { RefreshCw, Info, BarChart3 } from 'lucide-react';
import type { Analysis } from '../../../shared/types';
import { selectHighlights } from '../../../shared/comparisons';
import TeamBadge from '../../components/TeamBadge';
import OpportunitySection from '../../components/OpportunitySection';
import MarketBlocks from '../../components/MarketBlocks';
import { ComparisonLegend } from '../../components/OddsComparison';
import { api, dateLabel, pct } from '../../lib';
import './MatchDetail.css';

export default function MatchDetail({ id, onAnalysis }: { id: string; onAnalysis: (analysis: Analysis) => void }) {
  const [data, setData] = useState<Analysis | null>(null), [error, setError] = useState(''), [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(true), [search, setSearch] = useState('');
  useEffect(() => {
    const c = new AbortController(); setBusy(true); setData(null); setError('');
    api<Analysis>(`/analysis?id=${encodeURIComponent(id)}`, { signal: c.signal }).then(result => { if (!c.signal.aborted) { setData(result); onAnalysis(result); } }).catch(e => { if (e.name !== 'AbortError') setError(e.message); }).finally(() => { if (!c.signal.aborted) setBusy(false); });
    return () => c.abort();
  }, [id, refresh, onAnalysis]);
  useEffect(() => setSearch(''), [id]);
  if (!data) return <><a href="#/partidos" className="back-link">Volver a partidos</a><div className="empty-state glass" role={error ? 'alert' : 'status'}>{error || 'Preparando el análisis…'}</div></>;
  const { fixture: f, prediction: p, quotes, modelInfo } = data;
  const highlights = selectHighlights([data], { limit: 2, distinctFixtures: false });
  const scores = (p?.matrix.flatMap((row, h) => row.map((prob, a) => ({ score: `${h} – ${a}`, prob }))) ?? []).sort((a, b) => b.prob - a.prob).slice(0, 5);
  return <><a href="#/partidos" className="back-link">Volver a partidos</a>
    <section className="detail-hero glass" data-glow><div className="detail-meta"><span className="eyebrow">{f.competitionName}</span><span>{dateLabel(f.startsAt)} · hora peninsular</span></div><div className="detail-teams"><div><TeamBadge name={f.home}/><h1>{f.home}</h1></div><span className="detail-vs">VS<span>90 MIN</span></span><div><TeamBadge name={f.away} away/><h1>{f.away}</h1></div></div><div className="detail-bottom"><span>Prepartido · Sin prórroga ni penaltis</span><button className="secondary-button" disabled={busy} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={15}/>Actualizar cuotas</button></div></section>
    <ComparisonLegend/>
    <div className="detail-highlights"><OpportunitySection kind="featured" items={highlights.featured} linkToMatch={false}/><OpportunitySection kind="recommended" items={highlights.recommended} linkToMatch={false}/></div>
    <div className="detail-grid">
      {p || quotes.length ? <MarketBlocks markets={p?.markets ?? quotes.map(q => ({ key:q.marketKey, label:q.label ?? q.marketKey, group:q.group ?? 'Cuotas de la casa', probability:0, pushProbability:0, fairOdds:null }))} quotes={quotes} search={search} setSearch={setSearch}/> : <section className="glass empty-state"><BarChart3 size={30}/><h3>Aún no hay una estimación</h3>{modelForCompetition(f.competition) ? <><p>Actualiza el histórico y comprueba los nombres de los equipos.</p><a href="#/modelo" className="secondary-button">Configurar modelo</a></> : <p>Este torneo aún carece de modelo propio y Winamax no ofrece precios compatibles en este momento.</p>}</section>}
    <aside className="glass model-summary"><h2>Lectura del modelo</h2>{modelForCompetition(f.competition) === NATIONAL_MODEL && <p className="fineprint">Histórico compartido de selecciones absolutas. Se estima el partido sin ventaja por sede.</p>}{p && <><div className="rate-pair"><div><span>Goles previstos · local</span><strong>{p.homeRate.toFixed(2)}</strong></div><div><span>Goles previstos · visitante</span><strong>{p.awayRate.toFixed(2)}</strong></div></div><h3>Marcadores más probables</h3><div className="score-list">{scores.map(s => <div key={s.score}><strong>{s.score}</strong><div><span style={{ width: `${s.prob / scores[0].prob * 100}%` }}/></div><span>{pct(s.prob)}</span></div>)}</div></>}{modelInfo && <dl><div><dt>Histórico</dt><dd>{modelInfo.sampleSize} partidos</dd></div><div><dt>Muestra efectiva</dt><dd>{Math.round(modelInfo.effectiveSampleSize)}</dd></div><div><dt>Semivida</dt><dd>{modelInfo.options.halfLifeDays} días</dd></div><div><dt>Peso xG</dt><dd>{pct(modelInfo.options.xgWeight)}</dd></div><div><dt>Prueba 1X2</dt><dd>{modelInfo.evaluated || 'Sin evaluar'}</dd></div></dl>}</aside></div>
    <div className="notice"><Info size={18}/><div>{data.messages.map(m => <p key={m}>{m}</p>)}{quotes[0] && <p>Última consulta: {dateLabel(quotes[0].retrievedAt)}.</p>}<p>Córners, tarjetas, jugadores y apuestas por mitades necesitan datos y modelos específicos; no se estiman con el marcador final.</p></div></div>
  </>;
}
