// A regencia counts for every semester its period covers (not only by the day it was uploaded) · «Agregar mis regencias»
import assert from 'node:assert';
import { periodStart, periodEnd, regenciaKeysForPeriod, regenciaKeyForPeriod, regenciaShift } from '../src/lib/folders';
import { regenciaDue, regenciaDueDates, reportTasks } from '../src/lib/schedule';
import { addMonths } from '../src/lib/dates';
import { normalize, replaceAll, getData, mutate, deliveryOf, applyStep } from '../src/lib/store';
import { classifyDoc } from '../src/lib/docKind';
import { addMyDocsIn } from '../src/lib/myRegencias';
import { regenciaRows, expectedPeriod, monthRows } from '../src/lib/projectDates';
import { backend } from '../src/lib/backend';
import { scanFolders } from '../src/lib/scan';

assert.equal(periodStart('Mayo 2022 - Octubre 2023'), '2022-05');
assert.equal(periodStart('Noviembre - Abril 2024'), '2023-11');
assert.equal(periodStart('Abril - Mayo del 2022'), '2022-04');
assert.equal(periodStart('Septiembre 2024'), '2024-09');
assert.equal(periodEnd('Mayo 2022 - Octubre 2023'), '2023-10');

// opened 20 Apr 2021: semesters due 20 Oct 2021, 20 Apr 2022, 20 Oct 2022, 20 Apr 2023, 20 Oct 2023 …
const b = normalize({ projects: [{ id: 'V', code: 'D1-0400-2021', name: 'CONDOMINIO VILLA FRANCISCA', status: 'open', openedOn: '2021-04-20' }] }).projects[0];
assert.deepEqual(regenciaKeysForPeriod(b, 'Abril 2023 - Octubre 2023'), ['r:2023-10-20'], 'a normal 6-month period: one semester');
assert.deepEqual(regenciaKeysForPeriod(b, 'Mayo 2022 - Octubre 2023'), ['r:2022-10-20', 'r:2023-04-20', 'r:2023-10-20'], '18 months: three semesters');
assert.equal(regenciaKeyForPeriod(b, 'Mayo 2022 - Octubre 2023'), 'r:2023-10-20', 'the main one is still the end of the period');
assert.deepEqual(regenciaKeysForPeriod(b, 'Octubre 2021 - Octubre 2022'), ['r:2022-04-20', 'r:2022-10-20'], '12 months: two');
assert.deepEqual(regenciaKeysForPeriod(b, undefined), []);
console.log('periods OK');

// SETENA's receipt quotes the report it received
const rec = classifyDoc('Recepcion de Correspondencia 02271-2024 Expediente D1-0400-2021 Asunto: Informe de Regencia Ambiental IRA-III-2023 Periodo Mayo 2022 - Octubre 2023 recibido conforme '.repeat(2), 'D1-0400-2021');
assert.equal(rec.kind, 'receipt'); assert.equal(rec.period, 'Mayo 2022 - Octubre 2023'); assert.equal(rec.ira, 'IRA-III-2023'); assert.equal(rec.recV, 1);
console.log('receipt period OK');

// «Agregar mis regencias»: a hand-added PDF marks Elaboración / Firma of each semester it covers, never «Subida»
replaceAll(normalize({ projects: [{ id: 'V', code: 'D1-0400-2021', name: 'CONDOMINIO VILLA FRANCISCA', status: 'open', openedOn: '2021-04-20' }] }));
let res: ReturnType<typeof addMyDocsIn> = [];
mutate(d => {
  res = addMyDocsIn(d, 'V', [
    { name: 'IRA-III-2023.pdf', path: 'x/IRA-III-2023.pdf', info: { kind: 'regencia', ira: 'IRA-III-2023', period: 'Mayo 2022 - Octubre 2023', clientSigned: '2023-11-05', regenteSigned: '2023-11-02' } },
    { name: 'otra.pdf', path: 'x/otra.pdf', info: { kind: 'foreign', expediente: 'D1-9999-2020', period: 'Enero - Junio 2023' } }
  ], '2026-12-08');
});
assert.deepEqual(res[0].keys, ['r:2022-10-20', 'r:2023-04-20', 'r:2023-10-20']);
assert.equal(res[1].keys.length, 0); assert.match(res[1].note, /otro proyecto/);
const v = getData().projects[0];
for (const k of res[0].keys) {
  assert.equal(deliveryOf(v, k).letter, '2023-11-02', 'elaboración = regente signature');
  assert.equal(deliveryOf(v, k).signed, '2023-11-05', 'firma del cliente from the PDF');
  assert.equal(deliveryOf(v, k).uploaded, null, 'never marked as uploaded');
}
assert.equal(Object.keys(normalize(JSON.parse(JSON.stringify(getData()))).projects[0].myDocs ?? {}).length, 1, 'kept after save/load');
// the Regencias list shows the file and says it is missing in SETENA
const rows = regenciaRows(getData().projects[0], '2026-12-08');
const r22 = rows.find(r => r.key === '2022-10-20')!;
assert.equal(r22.period, 'Mayo 2022 - Octubre 2023');
assert.match(r22.note ?? '', /falta subirlo a la bitácora de SETENA/);
assert.ok(r22.files?.some(f => f.includes('IRA-III-2023.pdf')));
// received by SETENA (nota de recibido) but not uploaded: said so
mutate(d => { applyStep(d.projects[0], 'r:2023-04-20', 'received', '2023-11-20'); });
assert.match(regenciaRows(getData().projects[0], '2026-12-08').find(r => r.key === '2023-04-20')!.note ?? '', /SETENA la recibió el 20\/11\/2023/);
console.log('my regencias OK');

// the scanner: ONE SETENA regencia whose period covers three semesters checks all three as uploaded that day
replaceAll(normalize({ projects: [{ id: 'V', code: 'D1-0400-2021', name: 'CONDOMINIO VILLA FRANCISCA', status: 'open', openedOn: '2021-04-20',
  docs: { '2023-11-10_abcd.pdf': { kind: 'regencia', ira: 'IRA-III-2023', period: 'Mayo 2022 - Octubre 2023', clientSigned: '2023-11-05', placed: true, sigV: 3 } } }] }));
(backend as any).listTree = async (f: string) => [{ path: `${f}/2023/11 - Noviembre/Regencias/2023-11-10_abcd.pdf`, size: 1, modified: 0 }].filter(x => x.path.includes('D1-0400'));
(backend as any).moveAttachment = async (p: string) => p;
await scanFolders(true);
const s1 = getData().projects[0];
for (const k of ['r:2022-10-20', 'r:2023-04-20', 'r:2023-10-20']) assert.equal(deliveryOf(s1, k).uploaded, '2023-11-10', `${k} uploaded with the long report`);
assert.equal(deliveryOf(s1, 'r:2022-10-20').due ?? null, null, 'the older semesters keep their due date');
assert.equal(deliveryOf(s1, 'r:2022-04-20').uploaded, null, 'outside the period: still pending');
await scanFolders(true);
assert.equal(deliveryOf(getData().projects[0], 'r:2023-04-20').uploaded, '2023-11-10', 'a second scan changes nothing');
console.log('scanner long period OK');

// Jardines de Dulce Nombre (D1-0872-2024): IRA-I-2026 covers Mayo – Octubre 2026, signed 2 Nov, handed in in November.
// The next period is Noviembre 2026 – Abril 2027, due by 10 May 2027 (at most 10 days after it ends) — whatever the
// opening day, the periods follow the last regencia found.
for (const openedOn of ['2024-04-15', '2024-06-20', '2024-02-03']) {
  const jd: any = { id: 'j', code: 'D1-0872-2024', name: 'JARDINES DE DULCE NOMBRE', status: 'open', openedOn, createdOn: openedOn, noOpeningDate: false, deliveries: {},
    docs: { '2026-11-03_jjjj.pdf': { kind: 'regencia', ira: 'IRA-I-2026', period: 'Mayo 2026 - Octubre 2026', clientSigned: '2026-11-02', placed: true } } };
  const last = regenciaKeyForPeriod(jd, 'Mayo 2026 - Octubre 2026')!;
  const sh = regenciaShift(jd, '2028-01-01');
  const next = regenciaDueDates(jd, addMonths(last.slice(2), 1), '2028-01-01')[0];
  const due = sh[next] ?? regenciaDue(jd, next);
  assert.equal(due, '2027-05-10', `opened ${openedOn}: next regencia (Nov–Apr) due by 10 May 2027`);
}
// no regencia found: counted from the opening (the period starts the month after it)
const auto: any = { id: 'n', code: 'D1-0001-2025', name: 'N', status: 'open', openedOn: '2025-04-29', deliveries: {} };
assert.equal(regenciaDue(auto, '2025-10-29'), '2025-11-10', 'opened 29 Apr → May–Oct → due 10 Nov');
assert.equal(expectedPeriod('2027-05-10'), 'Noviembre 2026 - Abril 2027');
console.log('next period after the last regencia OK');

// The dad's example: October inspección + bitácora done, regencia in November, November's inspección not done.
// On 8 December, November is no longer due: December's replaces it.
const ex = normalize({ projects: [{ id: 'x', code: 'D1-0500-2024', name: 'X', status: 'open', openedOn: '2024-04-15',
  deliveries: { 'm:2026-10': { visit: '2026-10-15', uploaded: '2026-10-15' }, 'm:2026-11': { uploaded: '2026-11-20' }, 'r:2026-10-15': { letter: '2026-11-02', signed: '2026-11-02', uploaded: '2026-11-05' } },
  visits: ['2026-10'], uploads: ['2026-10', '2026-11'], regencias: ['2026-10-15'] }] });
const t8 = reportTasks(ex, '2026-12-08', '2026-12-31');
const insps = [...t8.overdue, ...t8.upcoming].filter(t => t.kind === 'inspection').map(t => t.month);
assert.deepEqual(insps, ['2026-12'], 'only December is pending; November was replaced');
assert.equal(t8.overdue.length, 0, 'nothing late on 8 Dec');
// on 30 November it was still November's (late)
assert.deepEqual(reportTasks(ex, '2026-11-30', '2026-11-30').overdue.filter(t => t.kind === 'inspection').map(t => t.month), ['2026-11']);
// the months list shows November as history
assert.equal(monthRows(ex.projects[0], '2026-12-08', 3).find(m => m.mk === '2026-11')!.state, 'history');
console.log('missed month replaced by the next OK');

// «Nota de finalización»: the letter telling SETENA the project finished (Solicitud de Cierre)
const pad = ' Atentamente, Ing. Franklin Brenes, regente ambiental. Sin otro particular, me despido. '.repeat(2);
const note1 = classifyDoc('Señores Secretaría Técnica Nacional Ambiental Presente Expediente D1-0848-2022 Por este medio les comunico la finalización de las obras del proyecto PUENTE LA GRAN VÍA' + pad, 'D1-0848-2022');
assert.deepEqual([note1.kind, note1.closingNotice], ['letter', true]);
const note2 = classifyDoc('Asunto: Solicitud de cierre del expediente D1-0848-2022. El proyecto ha finalizado en su totalidad.' + pad, 'D1-0848-2022');
assert.deepEqual([note2.kind, note2.closingNotice], ['letter', true], 'a note without the usual heading, but saying so');
const plain = classifyDoc('Señores Secretaría Técnica Nacional Ambiental Presente Expediente D1-0848-2022 Les remito el cambio de regente ambiental del proyecto' + pad, 'D1-0848-2022');
assert.equal(plain.kind, 'letter'); assert.equal(plain.closingNotice, undefined, 'an ordinary letter is not the closing note');
const rej = classifyDoc('De: Secretaria Tecnica Nacional Ambiental Le informamos que su solicitud de cierre no ha sido aceptada.' + pad, 'D1-0848-2022');
assert.equal(rej.kind, 'setena', "SETENA's own answer is not the regente's note");
console.log('closing note OK');
process.exit(0);
