// ===== 🧭 Salidas: field trips to visit projects (e.g. with Papá) =====
// A trip has a day, who goes, the projects to visit (in order), a «qué llevar» checklist and notes.
// «Terminar salida» marks each visited project's inspección on the trip's day and puts what was written
// for that stop into the month's notes, so nothing typed in the field is lost.
import type { AppData, Project, Trip } from './types';
import { addDays, fromISO, shortDate, uid } from './dates';
import { reportTasks, monthForVisit, REPORT_LABEL, type ReportTask } from './schedule';
import { applyStep, deliveryOf } from './store';

export const DEFAULT_BRING = [
  'Celular cargado (fotos con GPS)', 'Libreta y lapicero', 'Botas', 'Chaleco y casco',
  'Agua y algo de comer', 'Documentos de los proyectos'
];

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const dayName = (iso: string) => DAYS[fromISO(iso).getDay()];
export const tripTitle = (t: Trip) => t.title.trim() || `Salida del ${dayName(t.date)} ${shortDate(t.date)}`;

/** A new trip on `date`, with the usual people and checklist. */
export function newTrip(d: AppData, date: string, today: string): Trip {
  return {
    id: uid(), date, time: '', title: '', people: d.settings.tripPeople ?? 'Papá', meet: d.settings.home?.text ?? '',
    stops: [], bring: (d.settings.tripBring?.length ? d.settings.tripBring : DEFAULT_BRING).map(text => ({ id: uid(), text, done: false })),
    notes: '', finishedOn: null, createdOn: today
  };
}

/** The next free day for a trip: tomorrow, or the coming Saturday if `weekend`. */
export function nextTripDay(today: string, weekend = false): string {
  if (!weekend) return addDays(today, 1);
  const wd = fromISO(today).getDay();
  return addDays(today, ((6 - wd + 7) % 7) || 7);
}

/** What is pending for a project up to `until` (inspección, bitácora, regencia), oldest first. */
export function pendingOfProject(d: AppData, id: string, today: string, until: string): ReportTask[] {
  const t = reportTasks(d, today, until);
  return [...t.overdue, ...t.upcoming].filter(x => x.b.id === id);
}

export const taskText = (t: ReportTask) => REPORT_LABEL[t.kind] + (t.kind === 'inspection' || t.kind === 'bitacora' ? ` ${t.month.slice(5)}/${t.month.slice(2, 4)}` : '');

/** Projects worth visiting on `date`: one per project with a pending inspección up to a month after, most urgent first. */
export function suggestStops(d: AppData, today: string, date: string, skip: Set<string> = new Set()) {
  const t = reportTasks(d, today, addDays(date, 31));
  const m = new Map<string, { b: Project; tasks: ReportTask[]; date: string }>();
  for (const x of [...t.overdue, ...t.upcoming]) {
    if (x.kind !== 'inspection' || skip.has(x.b.id)) continue;
    const s = m.get(x.b.id);
    if (s) s.tasks.push(x); else m.set(x.b.id, { b: x.b, tasks: [x], date: x.date });
  }
  return [...m.values()].sort((a, c) => a.date.localeCompare(c.date));
}

/** Upcoming trips (not finished), soonest first. */
export const upcomingTrips = (d: AppData) => (d.trips ?? []).filter(t => !t.finishedOn).sort((a, c) => (a.date + a.time).localeCompare(c.date + c.time));

/** Text to send (WhatsApp) to whoever goes. */
export function tripText(d: AppData, t: Trip, mapUrl?: string): string {
  const lines = [`🧭 ${tripTitle(t)}${t.time ? ` · ${t.time}` : ''}`];
  if (t.people.trim()) lines.push(`Con: ${t.people.trim()}`);
  if (t.meet.trim()) lines.push(`Salida: ${t.meet.trim()}`);
  t.stops.forEach((s, i) => {
    const b = d.projects.find(x => x.id === s.projectId);
    if (b) lines.push(`${i + 1}. ${b.code} ${b.name}${b.location ? ` https://maps.google.com/?q=${b.location.lat},${b.location.lng}` : ''}`);
  });
  const bring = t.bring.filter(x => !x.done).map(x => x.text);
  if (bring.length) lines.push(`Llevar: ${bring.join(', ')}`);
  if (mapUrl) lines.push(`Ruta: ${mapUrl}`);
  return lines.join('\n');
}

/** «Terminar salida» inside a mutate: visited stops → inspección on the trip's day + notes into the month's notes.
 *  Returns how many inspections were marked and how many notes were saved. */
export function finishTripIn(d: AppData, tripId: string, today: string): { marked: number; notes: number } {
  const t = (d.trips ?? []).find(x => x.id === tripId);
  if (!t) return { marked: 0, notes: 0 };
  const date = t.date <= today ? t.date : today;
  let marked = 0, notes = 0;
  for (const s of t.stops) {
    const b = d.projects.find(x => x.id === s.projectId);
    if (!b) continue;
    // the oldest inspección still pending up to a month after the trip (catching up), else the visit's own month
    const pend = pendingOfProject(d, b.id, today, addDays(date, 31)).find(x => x.kind === 'inspection');
    const key = pend ? pend.key : (() => { const mk = monthForVisit(b, date); return mk ? `m:${mk}` : null; })();
    if (s.done && key) {
      const e = deliveryOf(b, key);
      if (!e.visit) { applyStep(b, key, 'visit', date); marked++; }
      if (!deliveryOf(b, key).photos) applyStep(b, key, 'photos', date);
    }
    const txt = s.notes.trim();
    if (txt) {
      const line = `🧭 ${shortDate(date)}${t.people.trim() ? ` (con ${t.people.trim()})` : ''}: ${txt}`;
      if (key) {
        const e = deliveryOf(b, key);
        b.deliveries = b.deliveries ?? {};
        if (!(e.notes ?? '').includes(line)) b.deliveries[key] ={ ...e, notes: [e.notes, line].filter(Boolean).join('\n') };
      } else if (!b.notes.includes(line)) b.notes = [b.notes, line].filter(Boolean).join('\n');
      notes++;
    }
  }
  t.finishedOn = today;
  return { marked, notes };
}
