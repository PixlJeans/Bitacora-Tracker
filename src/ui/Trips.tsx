// ===== 🧭 Salidas: plan the days out in the field (e.g. with Papá) =====
// Each trip: day and time, who goes, where to meet, the projects to visit in order (with what each one needs),
// a «qué llevar» checklist and notes per stop. Everything typed saves itself. «✓ Terminar salida» marks
// the inspección of every visited project on that day and moves the stop notes into the month's notes.
import { useEffect, useRef, useState } from 'react';
import type { AppData, Trip, TripStop } from '../lib/types';
import { isActiveProject } from '../lib/types';
import { getData, mutate } from '../lib/store';
import { DEFAULT_BRING, dayName, finishTripIn, newTrip, nextTripDay, pendingOfProject, suggestStops, taskText, tripText, tripTitle, upcomingTrips } from '../lib/trips';
import { REPORT_LABEL, type ReportTask } from '../lib/schedule';
import { addDays, longDate, shortDate, todayISO, uid } from '../lib/dates';
import { distanceKm, kmTxt, planRoute, routeKm, routeLink, type Point } from '../lib/geo';
import { backend } from '../lib/backend';
import { normalize as normalizeSearch } from '../lib/search';
import { confirmDialog, toast } from './core';
import { NoteBox } from './Delivery';
import { openEditor } from './ProjectEditor';

const ROAD = 1.35;
/** Last day of the date's month: what a visit that month can settle. */
const endOfMonth = (iso: string) => { const [y, m] = iso.split('-').map(Number); return new Date(y, m, 0, 12).toISOString().slice(0, 10); };

/** Changes one trip. Typing (undo:false) doesn't fill the undo list; adding / removing / finishing does. */
function upd(id: string, fn: (t: Trip, d: AppData) => void, undo = false) {
  mutate(d => { const t = d.trips?.find(x => x.id === id); if (t) fn(t, d); }, { undo });
}

/** Creates a trip (optionally with projects already in it) and returns its id. */
export function createTrip(date: string, projectIds: string[] = []): string {
  const t = newTrip(getData(), date, todayISO());
  t.stops = projectIds.map(projectId => ({ id: uid(), projectId, done: false, notes: '' }));
  mutate(d => { d.trips = [...(d.trips ?? []), t]; });
  return t.id;
}

/** A text field that keeps its own text while typing and saves a moment later (and when leaving it). */
function Field({ value, onSave, placeholder, className = '', type = 'text', width }: { value: string; onSave: (v: string) => void; placeholder?: string; className?: string; type?: string; width?: string }) {
  const [txt, setTxt] = useState(value);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = useRef({ v: value, onSave }); last.current.onSave = onSave;
  useEffect(() => { if (!t.current) setTxt(value); }, [value]);
  useEffect(() => () => { if (t.current) { clearTimeout(t.current); last.current.onSave(last.current.v); } }, []);
  const flush = () => { if (t.current) { clearTimeout(t.current); t.current = null; onSave(txt); } };
  return <input type={type} className={`modal-input sm ${className}`} style={width ? { width } : undefined} value={txt} placeholder={placeholder}
    onChange={e => {
      const v = e.target.value; setTxt(v); last.current.v = v;
      if (type !== 'text') { onSave(v); return; }
      if (t.current) clearTimeout(t.current);
      t.current = setTimeout(() => { t.current = null; onSave(v); }, 400);
    }}
    onBlur={flush} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); flush(); (e.target as HTMLInputElement).blur(); } }} />;
}

export function TripsView({ d }: { d: AppData }) {
  const today = todayISO();
  const up = upcomingTrips(d);
  const done = (d.trips ?? []).filter(t => t.finishedOn).sort((a, c) => c.date.localeCompare(a.date));
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => { if (focus) document.getElementById(`trip-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [focus]);
  // another view asked to open a trip (Tareas banner, Rutas «🧭 Salida»)
  useEffect(() => {
    const f = (e: Event) => setFocus(String((e as CustomEvent).detail));
    window.addEventListener('bt-trip-focus', f);
    return () => window.removeEventListener('bt-trip-focus', f);
  }, []);
  const add = (date: string) => { const id = createTrip(date); setFocus(id); toast(`🧭 Salida creada para el ${dayName(date)} ${shortDate(date)}`, true); };
  const sat = nextTripDay(today, true), tomorrow = nextTripDay(today);

  return (
    <div className="trips">
      <div className="tr-bar">
        <div>
          <h2 className="tr-h">🧭 Salidas al campo</h2>
          <p className="muted sm">Planea los días de visita: a qué proyectos ir, en qué orden, quién va y qué llevar. Lo que escribas en cada parada pasa a las notas del proyecto al terminar.</p>
        </div>
        <span className="grow" />
        <button className="btn primary" onClick={() => add(sat)}>＋ Salida el sábado {shortDate(sat)}</button>
        {tomorrow !== sat && <button className="btn" onClick={() => add(tomorrow)}>＋ Mañana</button>}
        <label className="btn tr-pick" title="Otra fecha">📅<input type="date" min={today} onChange={e => { if (e.target.value) { add(e.target.value); e.target.value = ''; } }} /></label>
      </div>

      {!up.length && (
        <div className="tr-empty">
          <div className="tr-empty-ic">🚙</div>
          <b>No hay salidas planeadas</b>
          <p className="muted sm">Crea una para el sábado: la app te sugiere los proyectos con inspección pendiente, ordena la ruta y arma la lista de qué llevar. También puedes crearla desde una ruta en «Rutas» (botón 🧭).</p>
        </div>
      )}
      {up.map(t => <TripCard key={t.id} t={t} d={d} />)}

      {done.length > 0 && (
        <details className="tr-done">
          <summary>✓ Salidas hechas <span className="tk-n">{done.length}</span></summary>
          {done.map(t => <DoneTrip key={t.id} t={t} d={d} />)}
        </details>
      )}
    </div>
  );
}

function TripCard({ t, d }: { t: Trip; d: AppData }) {
  const today = todayISO();
  const home = d.settings.home;
  const back = d.settings.roundTrip;
  const [adding, setAdding] = useState(t.stops.length === 0);
  const projects = t.stops.map(s => ({ s, b: d.projects.find(x => x.id === s.projectId)! })).filter(x => x.b);
  const located = projects.filter(x => x.b.location);
  const pts: Point[] = located.map(x => x.b.location!);
  const km = routeKm(pts, home, back);
  const visited = t.stops.filter(s => s.done).length;
  const days = Math.round((new Date(t.date + 'T12:00').getTime() - new Date(today + 'T12:00').getTime()) / 864e5);
  const when = days === 0 ? 'hoy' : days === 1 ? 'mañana' : days < 0 ? `hace ${-days} día(s)` : `en ${days} días`;

  const openRoute = () => {
    if (!pts.length) { toast('Ningún proyecto de esta salida tiene ubicación'); return; }
    backend.openMap(routeLink(pts, home, back)).catch(e => toast(String(e)));
  };
  const order = () => {
    const ordered = planRoute(located, home, back).map(x => x.s);
    const rest = t.stops.filter(s => !ordered.includes(s));
    upd(t.id, x => { x.stops = [...ordered, ...rest].map(s => x.stops.find(y => y.id === s.id)!); }, true);
    toast('🔀 Paradas ordenadas por la ruta más corta', true);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(tripText(getData(), t, pts.length ? routeLink(pts, home, back) : undefined)); toast('📋 Copiado: pégalo en WhatsApp'); }
    catch { toast('No se pudo copiar'); }
  };
  const finish = async () => {
    const notes = t.stops.filter(s => s.notes.trim()).length;
    const ok = await confirmDialog({
      icon: '🏁', title: 'Terminar salida',
      text: `${visited} de ${t.stops.length} proyecto(s) visitados: su inspección queda marcada el ${longDate(t.date <= today ? t.date : today)}.${notes ? ` Las notas de ${notes} parada(s) pasan a las notas del mes de cada proyecto.` : ''} Se puede deshacer.`,
      ok: 'Terminar'
    });
    if (!ok) return;
    let r = { marked: 0, notes: 0 };
    mutate(dd => { r = finishTripIn(dd, t.id, todayISO()); });
    toast(`🏁 Salida terminada · ${r.marked} inspección(es) marcadas${r.notes ? ` · ${r.notes} nota(s) guardadas en los proyectos` : ''}`, true);
  };
  const remove = async () => {
    if (t.stops.length && !(await confirmDialog({ title: 'Borrar salida', text: `«${tripTitle(t)}» con ${t.stops.length} proyecto(s). No cambia nada en los proyectos.`, ok: 'Borrar', danger: true }))) return;
    mutate(dd => { dd.trips = (dd.trips ?? []).filter(x => x.id !== t.id); });
    toast('Salida borrada', true);
  };

  return (
    <section className={`tr-card ${days < 0 ? 'past' : days <= 1 ? 'soon' : ''}`} id={`trip-${t.id}`}>
      <div className="tr-card-h">
        <div className="tr-date"><b>{shortDate(t.date).split(' ')[0]}</b><small>{shortDate(t.date).split(' ')[1]}</small></div>
        <div className="tr-title">
          <Field className="tr-name" value={t.title} placeholder={tripTitle({ ...t, title: '' })} onSave={v => upd(t.id, x => { x.title = v; })} />
          <small className="muted">{dayName(t.date)} · {when}{projects.length ? ` · ${projects.length} proyecto(s)` : ''}{pts.length > 0 && km * ROAD >= 0.5 ? ` · ~${kmTxt(km * ROAD)}` : ''}{visited ? ` · ${visited} visitado(s)` : ''}</small>
        </div>
        <span className="grow" />
        <button className="btn sm primary" onClick={openRoute} disabled={!pts.length} title="Abre la ruta en Google Maps, en este orden">🗺️ Ruta</button>
        <button className="btn sm" onClick={copy} title="Copiar día, hora, paradas, qué llevar y el enlace de la ruta, para mandarlo por WhatsApp">📋 WhatsApp</button>
      </div>

      <div className="tr-meta">
        <label>📅 <Field type="date" value={t.date} onSave={v => v && upd(t.id, x => { x.date = v; })} /></label>
        <label>🕗 <Field type="time" value={t.time} onSave={v => upd(t.id, x => { x.time = v; })} /></label>
        <label>👥 Con <Field value={t.people} placeholder="Papá" width="10rem" onSave={v => { upd(t.id, x => { x.people = v; }); mutate(dd => { dd.settings.tripPeople = v; }, { undo: false }); }} /></label>
        <label className="grow">📍 Salida <Field value={t.meet} placeholder="Casa, oficina…" onSave={v => upd(t.id, x => { x.meet = v; })} /></label>
      </div>

      <div className="tr-cols">
        <div className="tr-main">
          <h4>🚗 Paradas {projects.length > 1 && located.length > 1 && <button className="dp-link" onClick={order} title="Ordena las paradas con ubicación por la ruta más corta (desde tu 🏠 salida si la pusiste en Rutas)">🔀 ordenar ruta</button>}</h4>
          {!projects.length && <p className="muted sm">Agrega los proyectos que van a visitar.</p>}
          <ol className="tr-stops">
            {home && projects.length > 0 && <li className="tr-home">🏠 Salida{t.time ? ` · ${t.time}` : ''}</li>}
            {projects.map(({ s, b }, i) => <StopRow key={s.id} t={t} s={s} i={i} n={projects.length} d={d}
              leg={b.location ? (i === 0 ? (home ? distanceKm(home, b.location) : 0) : (projects[i - 1].b.location ? distanceKm(projects[i - 1].b.location!, b.location) : 0)) : 0} />)}
          </ol>
          {adding ? <AddStops t={t} d={d} onClose={() => setAdding(false)} />
            : <button className="btn sm tr-add" onClick={() => setAdding(true)}>＋ Agregar proyecto</button>}
        </div>

        <div className="tr-side">
          <Bring t={t} d={d} />
          <h4>📝 Notas de la salida</h4>
          <NoteBox value={t.notes} rows={3} className="general" placeholder="Combustible, peajes, a quién llamar, qué quedó pendiente…" onSave={v => upd(t.id, x => { x.notes = v; })} />
        </div>
      </div>

      <div className="tr-foot">
        <button className="dp-link danger-t" onClick={remove}>🗑️ Borrar salida</button>
        <span className="grow" />
        {projects.length > 0 && <span className="muted sm">Marca ✓ en cada proyecto visitado y escribe lo que vieron.</span>}
        <button className="btn primary" onClick={finish} disabled={!projects.length} title="Marca la inspección de los visitados y guarda sus notas en cada proyecto">🏁 Terminar salida</button>
      </div>
    </section>
  );
}

function StopRow({ t, s, i, n, d, leg }: { t: Trip; s: TripStop; i: number; n: number; d: AppData; leg: number }) {
  const today = todayISO();
  const b = d.projects.find(x => x.id === s.projectId)!;
  const pend = pendingOfProject(d, b.id, today, endOfMonth(t.date));
  const [open, setOpen] = useState(!!s.notes);
  const move = (dir: -1 | 1) => upd(t.id, x => { const j = i + dir; if (j < 0 || j >= x.stops.length) return; [x.stops[i], x.stops[j]] = [x.stops[j], x.stops[i]]; }, true);
  return (
    <li className={`tr-stop ${s.done ? 'done' : ''}`}>
      <div className="tr-stop-h">
        <label className="cl-check" title="Visitado">
          <input type="checkbox" checked={s.done} onChange={e => upd(t.id, x => { const y = x.stops.find(z => z.id === s.id); if (y) y.done = e.target.checked; })} />
          <span className="cl-box">{s.done && '✓'}</span>
        </label>
        <span className="rt-num">{i + 1}</span>
        <button className="tk-proj" title="Abrir el proyecto" onClick={() => openEditor(getData().projects.find(x => x.id === b.id) ?? b)}><b className="mono">{b.code}</b> <span>{b.name}</span></button>
        <span className="grow" />
        {leg > 0 && <small className="muted">+{kmTxt(leg * ROAD)}</small>}
        {b.location
          ? <button className="dp-link" title="Ver en Google Maps" onClick={() => backend.openMap(`https://www.google.com/maps/search/?api=1&query=${b.location!.lat},${b.location!.lng}`).catch(e => toast(String(e)))}>📍</button>
          : <button className="dp-link warn-t" title="Sin ubicación: no entra en la ruta" onClick={() => openEditor(b, undefined, 'location')}>📍?</button>}
        <button className={`dp-link ${s.notes ? 'has' : ''}`} title="Notas de esta parada" onClick={() => setOpen(v => !v)}>📝</button>
        <button className="icon-btn sm" disabled={i === 0} onClick={() => move(-1)} title="Subir">↑</button>
        <button className="icon-btn sm" disabled={i === n - 1} onClick={() => move(1)} title="Bajar">↓</button>
        <button className="icon-btn sm" title="Quitar de la salida" onClick={() => upd(t.id, x => { x.stops = x.stops.filter(z => z.id !== s.id); }, true)}>✕</button>
      </div>
      {pend.length > 0 && <div className="tr-pend">{pendChips(pend, today)}</div>}
      {open && <NoteBox value={s.notes} rows={2} placeholder="Qué vieron, qué falta, con quién hablaron…" onSave={v => upd(t.id, x => { const y = x.stops.find(z => z.id === s.id); if (y) y.notes = v; })} />}
    </li>
  );
}

function AddStops({ t, d, onClose }: { t: Trip; d: AppData; onClose: () => void }) {
  const today = todayISO();
  const [q, setQ] = useState('');
  const inTrip = new Set(t.stops.map(s => s.projectId));
  // other planned trips: don't suggest what is already going
  const elsewhere = new Set(upcomingTrips(d).filter(x => x.id !== t.id).flatMap(x => x.stops.map(s => s.projectId)));
  let sug = suggestStops(d, today, t.date, inTrip);
  // near the stops already chosen first
  const anchors = d.projects.filter(b => inTrip.has(b.id) && b.location).map(b => b.location!);
  if (anchors.length) sug = [...sug].sort((a, c) => near(a.b.location, anchors) - near(c.b.location, anchors));
  const add = (id: string) => { upd(t.id, x => { if (!x.stops.some(s => s.projectId === id)) x.stops.push({ id: uid(), projectId: id, done: false, notes: '' }); }, true); setQ(''); };
  const nq = normalizeSearch(q);
  const found = nq ? d.projects.filter(b => !b.archived && !inTrip.has(b.id) && normalizeSearch(`${b.code} ${b.code.replace(/-/g, '')} ${b.name}`).includes(nq)).slice(0, 8) : [];
  return (
    <div className="tr-addbox">
      <div className="tr-add-h">
        <input className="modal-input sm grow" autoFocus placeholder="Buscar proyecto por número o nombre…" value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && found[0]) add(found[0].id); if (e.key === 'Escape') onClose(); }} />
        <button className="dp-link" onClick={onClose}>listo</button>
      </div>
      {nq ? (
        <div className="tr-sug">{found.length ? found.map(b => <button key={b.id} className="tr-sug-b" onClick={() => add(b.id)}><b className="mono">{b.code}</b> {b.name}{!isActiveProject(b) && <small className="muted"> · no activo</small>}</button>)
          : <span className="muted sm">Ninguno coincide.</span>}</div>
      ) : sug.length > 0 && <>
        <small className="muted">{anchors.length ? 'Con inspección pendiente, los más cercanos primero:' : 'Con inspección pendiente, lo más atrasado primero:'}</small>
        <div className="tr-sug">{sug.slice(0, 10).map(x => (
          <button key={x.b.id} className={`tr-sug-b ${x.date < today ? 'late' : ''}`} onClick={() => add(x.b.id)} title={x.tasks.map(taskText).join(' · ')}>
            ＋ <b className="mono">{x.b.code}</b> <span>{x.b.name}</span>
            <small>{x.tasks.length > 1 ? `${x.tasks.length} pend.` : shortDate(x.date)}{!x.b.location ? ' · sin ubic.' : anchors.length && x.b.location ? ` · ${kmTxt(near(x.b.location, anchors))}` : ''}{elsewhere.has(x.b.id) ? ' · ya en otra salida' : ''}</small>
          </button>))}</div>
      </>}
    </div>
  );
}

/** What the project needs, in a few chips: inspecciones · bitácoras · regencia (one chip each kind). */
function pendChips(pend: ReportTask[], today: string) {
  const mm = (m: string) => `${m.slice(5)}/${m.slice(2, 4)}`;
  const chip = (k: string, list: ReportTask[], one: string, many: string) => {
    if (!list.length) return null;
    const first = list[0], late = first.date < today;
    return <span key={k} className={`tr-chip k-${k} ${late ? 'late' : ''}`} title={list.map(taskText).join(' · ')}>
      {list.length === 1 ? `${one} ${k === 'reg' ? '' : mm(first.month)}` : `${many.replace('#', String(list.length))} desde ${mm(first.month)}`}</span>;
  };
  const reg = pend.filter(x => x.kind === 'regElab' || x.kind === 'regSign' || x.kind === 'regUpload');
  return [
    chip('inspection', pend.filter(x => x.kind === 'inspection'), '🚗 Inspección', '🚗 # inspecciones'),
    chip('bitacora', pend.filter(x => x.kind === 'bitacora'), '📋 Bitácora', '📋 # bitácoras'),
    reg.length ? <span key="reg" className={`tr-chip k-reg ${reg[0].date < today ? 'late' : ''}`} title={reg.map(taskText).join(' · ')}>{REPORT_LABEL[reg[0].kind]}</span> : null
  ];
}

const near = (p: Point | null | undefined, anchors: Point[]) => p ? Math.min(...anchors.map(a => distanceKm(a, p))) : 9999;

function Bring({ t, d }: { t: Trip; d: AppData }) {
  const [txt, setTxt] = useState('');
  const left = t.bring.filter(x => !x.done).length;
  const add = () => { const v = txt.trim(); if (!v) return; upd(t.id, x => { x.bring.push({ id: uid(), text: v, done: false }); }); setTxt(''); };
  const mine = d.settings.tripBring?.length ? d.settings.tripBring : DEFAULT_BRING;
  const same = JSON.stringify(t.bring.map(x => x.text)) === JSON.stringify(mine);
  return (
    <div className="tr-bring">
      <h4>🎒 Qué llevar <small className="muted">{left ? `${left} por alistar` : '✓ todo listo'}</small></h4>
      {t.bring.map(x => (
        <label key={x.id} className={`tr-bring-i ${x.done ? 'done' : ''}`}>
          <input type="checkbox" checked={x.done} onChange={e => upd(t.id, y => { const z = y.bring.find(w => w.id === x.id); if (z) z.done = e.target.checked; })} />
          <span>{x.text}</span>
          <button className="icon-btn sm" title="Quitar" onClick={e => { e.preventDefault(); upd(t.id, y => { y.bring = y.bring.filter(w => w.id !== x.id); }); }}>✕</button>
        </label>
      ))}
      <div className="tr-bring-add">
        <input className="modal-input sm grow" placeholder="Agregar (Enter)" value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
      </div>
      {!same && <button className="dp-link sm" title="La próxima salida empieza con esta lista" onClick={() => { mutate(dd => { dd.settings.tripBring = t.bring.map(x => x.text); }, { undo: false }); toast('🎒 Lista guardada para las próximas salidas'); }}>Usar esta lista en las próximas salidas</button>}
    </div>
  );
}

function DoneTrip({ t, d }: { t: Trip; d: AppData }) {
  return (
    <div className="tr-donecard">
      <div className="tr-card-h">
        <b>{tripTitle(t)}</b>
        <small className="muted">{longDate(t.date)}{t.people ? ` · con ${t.people}` : ''} · {t.stops.filter(s => s.done).length}/{t.stops.length} visitados</small>
        <span className="grow" />
        <button className="dp-link" title="Volver a la lista de salidas planeadas" onClick={() => upd(t.id, x => { x.finishedOn = null; }, true)}>reabrir</button>
        <button className="dp-link danger-t" onClick={() => { mutate(dd => { dd.trips = (dd.trips ?? []).filter(x => x.id !== t.id); }); toast('Salida borrada', true); }}>borrar</button>
      </div>
      <ul className="tr-done-list">
        {t.stops.map(s => { const b = d.projects.find(x => x.id === s.projectId); return b && (
          <li key={s.id}>{s.done ? '✓' : '·'} <button className="tk-proj" onClick={() => openEditor(b)}><b className="mono">{b.code}</b> <span>{b.name}</span></button>{s.notes && <div className="muted sm tr-done-note">{s.notes}</div>}</li>
        ); })}
      </ul>
      {t.notes && <p className="muted sm tr-done-note">{t.notes}</p>}
    </div>
  );
}

/** The next trip, for the top of Tareas. */
export function NextTripBanner({ d }: { d: AppData }) {
  const today = todayISO();
  const t = upcomingTrips(d).find(x => x.date >= addDays(today, -3));
  if (!t) return null;
  const go = () => { window.dispatchEvent(new CustomEvent('bt:view', { detail: 'trips' })); setTimeout(() => window.dispatchEvent(new CustomEvent('bt-trip-focus', { detail: t.id })), 60); };
  const left = t.bring.filter(x => !x.done).length;
  return (
    <button type="button" className="tr-banner" onClick={go}>
      <span className="tr-banner-ic">🧭</span>
      <span><b>{t.date === today ? 'Hoy' : t.date === addDays(today, 1) ? 'Mañana' : `${dayName(t.date)[0].toUpperCase()}${dayName(t.date).slice(1)} ${shortDate(t.date)}`}: {tripTitle(t)}</b>
        <small className="muted"> · {t.stops.length} proyecto(s){t.people ? ` · con ${t.people}` : ''}{t.time ? ` · ${t.time}` : ''}{left ? ` · ${left} cosa(s) por alistar` : ''}</small></span>
      <span className="grow" /><span className="dp-link">Abrir ›</span>
    </button>
  );
}
