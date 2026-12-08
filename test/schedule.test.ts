import { computeReminders, monthState, monthlyDue, pendingThisMonth, nextRegencia, summary, dueInMonth, reportTasks, taskColumns } from '../src/lib/schedule';
import { normalize } from '../src/lib/store';
import assert from 'node:assert';

// Opened Jan 15 2026 → monthly on the 15th of each month; Regencia Jul 15 2026 (reminders from Jun 15)
const base = { createdOn: '2026-01-15', uploads: [], visits: [], regencias: [], noOpeningDate: false };
const d = normalize({
  projects: [
    { ...base, id: 'a', code: 'D1-0170-2026', name: 'VISTA DEL BOSQUE', status: 'open', openedOn: '2026-01-15' },
    { ...base, id: 'b', code: 'D1-0245-2019', name: 'LAS BRISAS', status: 'closing', openedOn: '2026-01-15' },
    { ...base, id: 'c', code: 'D1-0412-2020', name: 'LOS ROBLES', status: 'finished', openedOn: '2026-01-15' },
    { ...base, id: 'e', code: 'D1-0500-2026', name: 'FIN DE MES', status: 'new', openedOn: '2026-01-31' },
    { ...base, id: 'f', code: 'D1-0600-2026', name: 'ARCHIVADA', status: 'open', openedOn: '2026-01-15', archived: true },
  ],
  blocks: [{ id: 'x' }], settings: { reminderTime: '07:30', defaultReminderDay: 5 }
});
assert(!('bloques' in d), 'time blocks are gone');
const [a, bC, c, e, f] = d.projects;
// monthly: same day as the opening, from the following month
assert.equal(dueInMonth(a, '2026-01'), false, 'the opening month has no Informe Regencial');
assert.equal(monthlyDue(a, '2026-02'), '2026-02-15');
assert.equal(monthlyDue(e, '2026-02'), '2026-02-28', 'day 31 → end of February');
assert(!dueInMonth(bC, '2026-03'), 'closing request = finished: no monthly delivery');
assert(!dueInMonth(c, '2026-03') && !dueInMonth(f, '2026-03'), 'finished and archived: none');
// informe regencial
// opened 15 Jan: period February–July, due by 10 August (10 days after it ends)
assert.equal(nextRegencia(a, '2026-06-10')!.due, '2026-08-10');
assert.equal(nextRegencia(a, '2026-06-10')!.from, '2026-07-10');
assert.equal(nextRegencia(c, '2026-06-10'), null);
const t = new Date(2026, 5, 10, 12).getTime();
const av = computeReminders(d, t);
assert(av.some(x => x.key === 'm:a:2026-06') && !av.some(x => x.ref === 'b'));
assert(!av.some(x => x.ref === 'c' || x.ref === 'f'), 'no reminders for finished/archived');
const m = av.find(x => x.key === 'm:a:2026-06')!;
assert.equal(new Date(m.at).getDate(), 15); assert.equal(new Date(m.at).getHours(), 7);
assert.equal(new Date(av.find(x => x.key.startsWith('i:a:2026-07-15'))!.at).toDateString(), new Date(2026, 6, 10).toDateString());
// month states (calendar)
a.uploads.push('2026-04'); a.visits.push('2026-04'); a.uploads.push('2026-05');
assert.equal(monthState(a, '2026-01', '2026-06-20'), 'outside');
// v52: tasks from before last month are history («missed»), not pending work
assert.equal(monthState(a, '2026-03', '2026-06-20'), 'missed');
const r = reportTasks(d, '2026-06-20', '2026-06-30');
// v77: a month not done is replaced by the next one: on 20 June only June is late (May is history)
assert.deepEqual([...new Set(r.overdue.filter(x => x.b.id === 'a').map(x => x.month))], ['2026-06'], 'only this month is late');
assert.equal(taskColumns(a, '2026-06-20').inspection.behind, 1, 'June inspection behind, May was replaced');
// a Regencia stays pending until the next one is due
assert.equal(nextRegencia(a, '2026-12-20')!.key, '2026-07-15');
assert.equal(nextRegencia(a, '2027-01-20')!.key, '2026-07-15', 'still pending until the next one is due (10 Feb 2027)');
assert.equal(nextRegencia(a, '2027-02-20')!.key, '2027-01-15', 'July 2026 regencia became history once the next one was due');
assert.equal(monthState(a, '2026-04', '2026-06-20'), 'done');
assert.equal(monthState(a, '2026-05', '2026-06-20'), 'partial');
assert.equal(monthState(a, '2026-06', '2026-06-10'), 'today');
assert.equal(monthState(a, '2026-06', '2026-06-20'), 'overdue');
assert.equal(monthState(a, '2026-08', '2026-06-20'), 'future');
console.log('pending on Jun 20:', pendingThisMonth(d, '2026-06-20').map(b => b.code));
console.log(summary(d, '2026-06-20'));
console.log('OK');
process.exit(0);
