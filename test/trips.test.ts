// Notes survive undo · 🧭 Salidas (field trips)
import assert from 'node:assert';
import { normalize, replaceAll, getData, mutate, markStep, setProjectNotes, setGeneralNotes, editDelivery, Undo, deliveryOf, keepTypedText } from '../src/lib/store';
import { newTrip, finishTripIn, suggestStops, tripText, nextTripDay, upcomingTrips } from '../src/lib/trips';

const today = '2026-12-08';
const base = normalize({
  projects: [
    { id: 'A', code: 'D1-0001-2024', name: 'CONDOMINIO A', status: 'open', openedOn: '2024-03-10', location: { lat: 9.9, lng: -84.1, text: '' } },
    { id: 'B', code: 'D1-0002-2024', name: 'BODEGA B', status: 'open', openedOn: '2024-05-20' }
  ]
});

// ---- 1. Undo must not take back notes typed after the last undo step ----
replaceAll(structuredClone(base));
markStep('A', 'm:2026-11', 'visit', '2026-11-12');            // an undo step
setProjectNotes('A', 'Llamar al guarda antes de entrar');      // typed afterwards (no undo step)
setGeneralNotes('Comprar libreta');
editDelivery('A', 'm:2026-12', { notes: 'Faltan fotos del tanque' }, { undo: false });
assert.ok(Undo.pop(), 'undo works');
const p = getData().projects.find(x => x.id === 'A')!;
assert.equal(deliveryOf(p, 'm:2026-11').visit, null, 'the check was undone');
assert.equal(p.notes, 'Llamar al guarda antes de entrar', 'project notes kept after undo');
assert.equal(getData().notes, 'Comprar libreta', 'general notes kept after undo');
assert.equal(deliveryOf(p, 'm:2026-12').notes, 'Faltan fotos del tanque', 'month notes kept after undo');
// keepTypedText alone: clearing a note is also kept
const o = structuredClone(getData()), n = structuredClone(getData());
n.projects[0].notes = '';
assert.equal(keepTypedText(o, n).projects[0].notes, '', 'an emptied note stays empty');
console.log('notes / undo OK');

// ---- 2. Trips ----
replaceAll(structuredClone(base));
assert.equal(nextTripDay('2026-12-08', true), '2026-12-12', 'Tuesday → coming Saturday');
assert.equal(nextTripDay('2026-12-12', true), '2026-12-19', 'Saturday → next Saturday');
const t = newTrip(getData(), '2026-12-12', today);
assert.equal(t.people, 'Papá');
assert.ok(t.bring.length >= 4);
const sug = suggestStops(getData(), today, t.date);
assert.ok(sug.some(s => s.b.id === 'A') && sug.some(s => s.b.id === 'B'), 'both projects have a pending inspección');
t.stops = [{ id: 's1', projectId: 'A', done: true, notes: 'Tanque séptico con fuga' }, { id: 's2', projectId: 'B', done: false, notes: '' }];
mutate(d => { d.trips = [t]; });
assert.equal(upcomingTrips(getData()).length, 1);
assert.match(tripText(getData(), t), /1\. D1-0001-2024 CONDOMINIO A https:\/\/maps\.google\.com\/\?q=9\.9,-84\.1/);
// trips survive save/load
const again = normalize(JSON.parse(JSON.stringify(getData())));
assert.equal(again.trips?.[0].stops.length, 2);
assert.equal(again.trips?.[0].stops[0].notes, 'Tanque séptico con fuga');

let r = { marked: 0, notes: 0 };
mutate(d => { r = finishTripIn(d, t.id, '2026-12-12'); });
assert.equal(r.marked, 1, 'only the visited stop gets its inspección');
assert.equal(r.notes, 1);
const a = getData().projects.find(x => x.id === 'A')!;
const key = Object.entries(a.deliveries ?? {}).find(([, e]) => e.visit === '2026-12-12')?.[0];
assert.ok(key, 'inspección marked on the trip day');
assert.match(deliveryOf(a, key!).notes ?? '', /🧭 12 dic \(con Papá\): Tanque séptico con fuga/, 'stop notes in that month');
assert.equal(Object.values(getData().projects.find(x => x.id === 'B')!.deliveries ?? {}).filter(e => e.visit).length, 0, 'not visited → not marked');
assert.equal(getData().trips![0].finishedOn, '2026-12-12');
assert.equal(upcomingTrips(getData()).length, 0);
// finishing twice does not duplicate the note
mutate(d => { finishTripIn(d, t.id, '2026-12-12'); });
assert.equal((deliveryOf(getData().projects.find(x => x.id === 'A')!, key!).notes ?? '').split('Tanque').length, 2);
// a stop for a deleted project is dropped on load
const raw = JSON.parse(JSON.stringify(getData())); raw.trips[0].stops.push({ id: 'x', projectId: 'ZZZ', done: false, notes: '' });
assert.equal(normalize(raw).trips![0].stops.length, 2);
console.log('trips OK');
process.exit(0); // store.ts leaves timers running
