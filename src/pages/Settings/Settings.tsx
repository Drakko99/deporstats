import { useEffect, useState } from 'react';
import { Check, KeyRound, Search } from 'lucide-react';
import type { Tournament } from '../../../shared/competition-catalog';
import { normalizeSearch } from '../../../shared/market-catalog';
import { api } from '../../lib';
import './Settings.css';

interface Props {
  tournaments: Tournament[];
  choices: Record<string,boolean>;
  onApply: (value: Record<string,boolean>) => void;
  loading: boolean;
}

export default function Settings({ tournaments, choices, onApply, loading }: Props) {
  const [draft, setDraft] = useState(choices);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(24);
  const [status, setStatus] = useState<{oddsConfigured:boolean} | null>(null);
  useEffect(() => { api<{oddsConfigured:boolean}>('/status').then(setStatus).catch(() => setStatus(null)); }, []);
  const enabled = (t: Tournament) => draft[t.id] ?? Boolean(t.model);
  const changed = tournaments.some(t => enabled(t) !== (choices[t.id] ?? Boolean(t.model)));
  const filtered = tournaments.filter(t => normalizeSearch(t.name+' '+t.country).includes(normalizeSearch(search.trim())));
  const toggle = (t: Tournament) => setDraft(previous => {
    const next = { ...previous };
    const value = !(previous[t.id] ?? Boolean(t.model));
    if (value === Boolean(t.model)) delete next[t.id];
    else next[t.id] = value;
    return next;
  });
  return <>
    <div className="page-heading"><div><p className="eyebrow">AJUSTES</p><h1>Competiciones<span>.</span></h1><p>Elige los torneos que quieres seguir en el panel y el calendario.</p></div></div>
    <section className="glass settings-panel">
      <div className="section-heading"><h2>Torneos con partidos próximos</h2><span className="count-pill">{tournaments.filter(enabled).length} seleccionados</span></div>
      <label className="search-input tournament-search"><Search size={18}/><input aria-label="Buscar torneo o país" value={search} onChange={e => { setSearch(e.target.value); setLimit(24); }} placeholder="Buscar torneo o país…"/></label>
      <div className="competition-grid">
        {filtered.slice(0,limit).map(t => <button key={t.id} type="button" className={'competition-choice'+(enabled(t) ? ' selected' : '')} onClick={() => toggle(t)} aria-pressed={enabled(t)}>
          <span className="competition-monogram" style={{color:t.color}}>{t.name.slice(0,2).toUpperCase()}</span>
          <span><strong>{t.name}</strong><span>{t.country} · {t.count} {t.count===1 ? 'partido' : 'partidos'}</span><small>{t.model ? 'Con modelo propio' : 'Solo cuotas de la casa'}</small></span>
          <span className="checkbox" aria-hidden="true">{enabled(t) && <Check size={14}/>}</span></button>)}
      </div>
      {!filtered.length && <p role="status">{loading ? 'Consultando el calendario…' : search ? 'No hay torneos que coincidan con la búsqueda.' : 'No hay torneos disponibles en el calendario cargado.'}</p>}
      <div className="tournament-actions">
        {filtered.length>limit && <button className="secondary-button" onClick={() => setLimit(n => n+48)}>Ver más torneos</button>}
        <button className="primary-button" disabled={!changed} onClick={() => onApply(draft)}>Aplicar selección</button>
      </div>
      <p className="fineprint">El catálogo abarca los próximos siete días. Las competiciones con modelo se activan al aparecer. Tus preferencias se conservan para la siguiente edición.</p>
    </section>
    <section className="glass settings-panel"><KeyRound size={23} className="mint"/><h2>Conexión de cuotas</h2>
      <span className={'connection-tag'+(status?.oddsConfigured ? ' connected' : '')}>{status === null ? 'Comprobando configuración' : status.oddsConfigured ? 'Clave configurada' : 'Falta la clave del servidor'}</span>
      <p>Configura <code>ODDSPAPI_API_KEY</code> en el servidor. En local, guárdala en <code>.env</code> y reinicia la aplicación.</p>
    </section>
  </>;
}
