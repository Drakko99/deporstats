import { useState } from 'react';
import { Search } from 'lucide-react';
import type { Analysis } from '../../../shared/types';
import GlassSelect from '../../components/GlassSelect';
import type { Tournament } from '../../../shared/competition-catalog';
import MatchList from '../../components/MatchList';
import { ComparisonLegend } from '../../components/OddsComparison';
import './Matches.css';

export default function Matches({ analyses, loading, tournaments }: { tournaments:Tournament[]; analyses: Analysis[]; loading: boolean }) {
  const [search, setSearch] = useState(''), [league, setLeague] = useState('all');
  const filtered = analyses.filter(a => (!tournaments.some(t => t.id === league) || a.fixture.competition === league) && `${a.fixture.home} ${a.fixture.away}`.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es'))).sort((a,b) => a.fixture.startsAt.localeCompare(b.fixture.startsAt));
  return <><div className="page-heading"><div><p className="eyebrow">CALENDARIO</p><h1>Partidos<span>.</span></h1><p>Las cuotas de tus competiciones, partido a partido.</p></div><span className="count-pill">{filtered.length} partidos</span></div>
    <div className="match-toolbar"><label className="search-input glass"><Search size={18}/><input placeholder="Buscar equipo…" aria-label="Buscar equipo" value={search} onChange={e => setSearch(e.target.value)}/></label><GlassSelect label="Filtrar por torneo" value={tournaments.some(t => t.id === league) ? league : 'all'} onChange={setLeague} options={[{value:'all',label:'Todos los torneos'}, ...tournaments.map(t => ({value:t.id,label:t.name+' · '+t.country}))]}/></div>
    <ComparisonLegend/><MatchList analyses={filtered} loading={loading}/>
  </>;
}
