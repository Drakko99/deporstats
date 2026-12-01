import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, CalendarDays, LayoutDashboard, SlidersHorizontal, PanelLeftClose, PanelLeftOpen, Menu, X, Goal, RefreshCw, LogOut, LockKeyhole } from 'lucide-react';
import type { Analysis } from '../shared/types';
import { motion, useReducedMotion } from 'motion/react';
import type { Tournament } from '../shared/competition-catalog';
import { competitions } from '../shared/competitions';
import { api } from './lib';
import PitchBackground from './components/PitchBackground';
import usePointerLight from './components/usePointerLight';
import { useAuth } from './components/Auth/AuthGate';
import Dashboard from './pages/Dashboard/Dashboard';
import Matches from './pages/Matches/Matches';
import MatchDetail from './pages/MatchDetail/MatchDetail';
import Model from './pages/Model/Model';
import Settings from './pages/Settings/Settings';

/** Las preferencias siguen funcionando aunque el navegador no permita persistirlas. */
function stored<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}
const navigation = [
  { path: '/', label: 'Panel', icon: LayoutDashboard },
  { path: '/partidos', label: 'Partidos', icon: CalendarDays },
  { path: '/modelo', label: 'Modelo', icon: Activity },
  { path: '/ajustes', label: 'Ajustes', icon: SlidersHorizontal }
];

export default function App() {
  usePointerLight();
  const { enabled: managedAccess, authenticated, requestLogin, logout } = useAuth();
  const [route, setRoute] = useState(location.hash.slice(1) || '/');
  const reduceMotion = useReducedMotion();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [choices, setChoices] = useState<Record<string, boolean>>(() => {
    const saved = stored<unknown>('deporstats-tournaments-v2', null);
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      return Object.fromEntries(Object.entries(saved).filter(([,v]) => typeof v === 'boolean'));
    }
    const legacy = stored<unknown>('deporstats-competitions', null);
    return Array.isArray(legacy) ? Object.fromEntries(competitions.filter(c => !legacy.includes(c.id)).map(c => [c.id,false])) : {};
  });
  const [collapsed, setCollapsed] = useState(stored<boolean>('deporstats-sidebar', false) === true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  const sidebar = useRef<HTMLElement>(null);
  const [analyses, setAnalyses] = useState<Analysis[]>([]), [error, setError] = useState('');
  const updateAnalysis = useCallback((analysis: Analysis) => setAnalyses(previous => previous.map(item => item.fixture.id === analysis.fixture.id ? analysis : item)), []);
  const [loading, setLoading] = useState(true), [refresh, setRefresh] = useState(0);


  useEffect(() => {
    const reload = () => setRefresh(value => value + 1);
    window.addEventListener('deporstats:models-updated', reload);
    return () => window.removeEventListener('deporstats:models-updated', reload);
  }, []);
  useEffect(() => {
    const listener = () => {
      setRoute(location.hash.slice(1) || '/');
      setMobileOpen(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', listener);
    return () => window.removeEventListener('hashchange', listener);
  }, []);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 700px)');
    const change = () => { setIsMobile(query.matches); setMobileOpen(false); };
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const focusable = () => [...(sidebar.current?.querySelectorAll<HTMLElement>('a,button') ?? [])].filter(element => element.offsetParent !== null);
    sidebar.current?.querySelector<HTMLElement>('.mobile-close')?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
      if (event.key === 'Tab') {
        const items = focusable(), first = items[0], last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keyboard);
    return () => { document.removeEventListener('keydown', keyboard); previousFocus?.focus(); };
  }, [mobileOpen]);
  useEffect(() => {
    try {
      localStorage.setItem('deporstats-tournaments-v2', JSON.stringify(choices));
      localStorage.setItem('deporstats-sidebar', JSON.stringify(collapsed));
    } catch { /* Preferencias temporales cuando el almacenamiento está deshabilitado. */ }
  }, [choices, collapsed]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const params = new URLSearchParams();
    for (const [id, enabled] of Object.entries(choices)) params.append(enabled ? 'add' : 'hide', id);
    api<{ analyses: Analysis[]; tournaments: Tournament[]; warnings?: string[] }>('/fixtures?'+params, { signal: controller.signal })
      .then(result => {
        if (controller.signal.aborted) return;
        setAnalyses(result.analyses); setTournaments(result.tournaments);
        if (result.warnings?.length) setError([...new Set(result.warnings)].join(' · '));
      })
      .catch(error => { if (error.name !== 'AbortError') setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [choices, refresh]);

  const current = Math.max(0, navigation.findIndex(item => item.path === route || item.path === '/partidos' && route.startsWith('/partido/')));
  const selected = tournaments.filter(t => choices[t.id] ?? Boolean(t.model));
  const selectedIds = new Set(selected.map(t => t.id));
  const visible = analyses.filter(a => selectedIds.has(a.fixture.competition));
  return <div className={`app-shell ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'menu-open' : ''}`}>
    <PitchBackground/>
    <a className="skip-link" href="#content" onClick={event => { event.preventDefault(); document.getElementById('content')?.focus(); }}>Saltar al contenido</a>
    {mobileOpen && <button className="sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú"/>}
    <aside ref={sidebar} className="sidebar" aria-label="Menú principal" role={isMobile ? 'dialog' : undefined} aria-modal={isMobile && mobileOpen ? true : undefined} inert={isMobile && !mobileOpen}>
      <a className="brand" href="#/" aria-label="DeporStats, inicio"><span className="brand-symbol"><Goal size={28}/></span><span>Depor<span className="brand-light">Stats</span></span></a>
      <button className="mobile-close icon-button" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú"><X size={20}/></button>
      <nav className="navigation" aria-label="Navegación principal">
        <motion.span aria-hidden="true" className="nav-indicator" initial={false} animate={{ y: current * 61 }} transition={reduceMotion ? {duration:0} : {type:'spring',stiffness:420,damping:33,mass:.78}}/>
        {navigation.map(item => <a key={item.path} href={'#' + item.path} className={navigation[current].path === item.path ? 'active' : ''} aria-current={navigation[current].path === item.path ? 'page' : undefined} title={item.label}><item.icon size={20}/><span>{item.label}</span></a>)}
      </nav>
      <div className="sidebar-bottom"><button className="collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Ampliar menú' : 'Plegar menú'}>{collapsed ? <PanelLeftOpen size={20}/> : <PanelLeftClose size={20}/>}<span>Plegar menú</span></button></div>
    </aside>
    <div className="main-shell" inert={mobileOpen}>
      <header className="topbar"><div className="topbar-left"><button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)} aria-label="Abrir menú" aria-expanded={mobileOpen}><Menu size={22}/></button><span className="sport-chip"><Goal size={18}/><span>Fútbol</span></span><span className="topbar-divider"/><span className="topbar-section">{navigation[current].label}</span></div><div className="topbar-actions"><button className="icon-button refresh" onClick={() => setRefresh(r => r + 1)} aria-label="Actualizar partidos" disabled={loading}><RefreshCw size={18} className={loading ? 'spin' : ''}/></button>{managedAccess && <button className="icon-button auth-action" onClick={() => authenticated ? void logout() : requestLogin()} aria-label={authenticated ? "Cerrar sesión de edición" : "Acceso de edición"} title={authenticated ? "Cerrar sesión de edición" : "Acceso de edición"}>{authenticated ? <LogOut size={18}/> : <LockKeyhole size={18}/>}</button>}</div></header>
      <main id="content" tabIndex={-1}>
        <div className="data-banner real"><span>DATOS REALES</span>Prepartido · Winamax España · Modelo de goles</div>
        {error && <div className="notice error" role="alert">{error}</div>}
        <div className="page-view"><div className="page-enter" key={route}>{route.startsWith('/partido/') ? <MatchDetail id={decodeURIComponent(route.slice(9))} onAnalysis={updateAnalysis}/> : route === '/modelo' ? <Model/> : route === '/ajustes' ? <Settings tournaments={tournaments} choices={choices} onApply={setChoices} loading={loading}/> : route === '/partidos' ? <Matches analyses={visible} loading={loading} tournaments={selected}/> : <Dashboard analyses={visible} loading={loading} selectedCount={selected.length}/>}</div></div>
        <footer className="page-footer"><a href="#/" className="footer-brand"><Goal size={17}/>DeporStats</a><nav aria-label="Enlaces del pie"><a href="#/modelo">Metodología</a><a href="#/ajustes">Competiciones</a></nav></footer>
      </main>
    </div>
  </div>;
}
