// ===== Where each file is saved on disk (inside the data folder) =====
//   Proyectos/<Código - Nombre>/Inicio de obras/
//   Proyectos/<Código - Nombre>/<Año>/<MM - Mes>/Fotos/        ← photos of that month's Inspección
//   Proyectos/<Código - Nombre>/<Año>/<MM - Mes>/Regencias/    ← the Regencia documents (Word / PDF)
//   Proyectos/<Código - Nombre>/<Año>/<MM - Mes>/Notas de recibido/ ← the receipt SETENA sends for a Regencia
import type { Project } from './types';
import { inspectionDate, regenciaAnchor, regenciaDueDates } from './schedule';
import { addMonths, fromISO } from './dates';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** Same cleaning as the desktop app does on disk (folder_name in lib.rs): no \\ / : * ? " < > | */
export const cleanName = (s: string) => {
  const c = s.replace(/[\u0000-\u001f\\/:*?"<>|]/g, '-').trim().replace(/^\.+|\.+$/g, '').trim();
  return c ? [...c].slice(0, 120).join('') : 'Sin nombre';
};

export const projectFolder = (b: Pick<Project, 'code' | 'name'>) => `Proyectos/${cleanName(`${b.code} - ${b.name}`)}`;

/** Regencia whose (possibly moved) date falls in month `ym`, if any. */
export function regenciaKeyFor(b: Project, ym: string): string | null {
  const k = regenciaDueDates(b, b.openedOn, addMonths(`${ym}-01`, 7)).find(x => regenciaAnchor(b, x).slice(0, 7) === ym);
  return k ? `r:${k}` : null;
}

/** Regencia closest in time to `date` (within 6 months): a regencia is often uploaded a few months before or after
 *  its due date, so its document is matched to the nearest one. */
export function regenciaKeyNear(b: Project, date: string): string | null {
  const t = fromISO(date).getTime();
  let best: string | null = null, bestD = 184 * 864e5;
  for (const k of regenciaDueDates(b, b.openedOn, addMonths(date, 13))) {
    const d = Math.abs(fromISO(regenciaAnchor(b, k)).getTime() - t);
    if (d <= bestD) { best = k; bestD = d; }
  }
  return best ? `r:${best}` : null;
}

const MONTH_NUM: Record<string, number> = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };

/** Last month of a regencia's period: «Agosto 2023 - Enero 2024» → 2024-01 · «Abril - Mayo del 2022» → 2022-05 ·
 *  «Septiembre 2024» → 2024-09. null if it can't be read. */
export function periodEnd(period: string | undefined): string | null {
  if (!period) return null;
  const words = period.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]+|\d{4}/g) ?? [];
  const months = words.filter(w => MONTH_NUM[w]), years = words.filter(w => /^\d{4}$/.test(w));
  if (!months.length || !years.length) return null;
  return `${years[years.length - 1]}-${String(MONTH_NUM[months[months.length - 1]]).padStart(2, '0')}`;
}

/** The Regencia (key = automatic due date) a regencia document covers, by the END of its period: the due date
 *  closest to it, within 3 months. null if the period is unknown or nothing is that close. */
export function regenciaKeyForPeriod(b: Project, period: string | undefined): string | null {
  const end = periodEnd(period);
  if (!end || b.noOpeningDate) return null;
  const t = fromISO(`${end}-15`).getTime();
  let best: string | null = null, bestD = 95 * 864e5;
  for (const k of regenciaDueDates(b, addMonths(`${end}-01`, -5), addMonths(`${end}-28`, 5))) {
    const d = Math.abs(fromISO(k).getTime() - t); // its own (automatic) date: a moved due date doesn't count
    if (d < bestD) { best = k; bestD = d; }
  }
  return best ? `r:${best}` : null;
}

/** First month of a regencia's period: «Mayo 2022 - Octubre 2023» → 2022-05 · «Noviembre - Abril 2024» → 2023-11 ·
 *  «Abril - Mayo del 2022» → 2022-04. null if it can't be read. */
export function periodStart(period: string | undefined): string | null {
  if (!period) return null;
  const words: string[] = period.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z]+|\d{4}/g) ?? [];
  const months = words.filter(w => MONTH_NUM[w]), years = words.filter(w => /^\d{4}$/.test(w));
  if (!months.length || !years.length) return null;
  const m0 = MONTH_NUM[months[0]], m1 = MONTH_NUM[months[months.length - 1]];
  // the year written right after the first month, else the only year (one year back if the months wrap around)
  const i = words.indexOf(months[0]), y0 = /^\d{4}$/.test(words[i + 1] ?? '') ? Number(words[i + 1]) : Number(years[years.length - 1]) - (years.length === 1 && m0 > m1 ? 1 : 0);
  return `${y0}-${String(m0).padStart(2, '0')}`;
}

/** EVERY Regencia a regencia document covers: the one of the end of its period (regenciaKeyForPeriod) and, when the
 *  period is longer (e.g. «Mayo 2022 - Octubre 2023», handed in late for several semesters), each semester whose
 *  due date falls inside it. Oldest first. */
export function regenciaKeysForPeriod(b: Project, period: string | undefined): string[] {
  const last = regenciaKeyForPeriod(b, period);
  if (!last) return [];
  const start = periodStart(period), end = periodEnd(period);
  if (!start || !end || monthsBetween(start, end) < 8) return [last];
  // a semester is inside when its own due month is at least 5 months after the period starts (it has ~6 months in it)
  const from = addMonths(`${start}-01`, 5).slice(0, 7);
  const keys = regenciaDueDates(b, `${from}-01`, last.slice(2)).filter(k => k.slice(0, 7) >= from && `r:${k}` < last).map(k => `r:${k}`);
  return [...new Set([...keys, last])];
}

/** Months from 'YYYY-MM' a to b. */
const monthsBetween = (a: string, b: string) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

/** Postponed semesters: when the regencias actually cover other months than the ones counted from the opening
 *  (e.g. the last one covered «Mayo 2024 - Enero 2025» for the semester due in October), the semesters after the
 *  last one handed in move by the same number of months. Returns the new due date for each later Regencia key
 *  (only those that move). Only from the periods written in the regencias themselves. */
export function regenciaShift(b: Project, until: string): Record<string, string> {
  if (b.noOpeningDate) return {};
  let lastKey = '', lastEnd = '';
  for (const x of Object.values(b.docs ?? {})) {
    if (x.kind !== 'regencia') continue;
    const k = regenciaKeyForPeriod(b, x.period)?.slice(2), end = periodEnd(x.period);
    if (k && end && k > lastKey) { lastKey = k; lastEnd = end; }
  }
  if (!lastKey) return {};
  // the next period starts the month after the last one found ends; each is due the 10th of the month after it
  // ends (a key's own month is the month right after its automatic period)
  const shift = monthsBetween(lastKey.slice(0, 7), lastEnd);
  if (!shift) return {};
  const out: Record<string, string> = {};
  for (const k of regenciaDueDates(b, addMonths(`${lastKey.slice(0, 7)}-01`, 1), until)) {
    if (k <= lastKey) continue;
    // its period ends `shift` months later than counted from the opening; due the 10th of the month after
    out[k] = `${addMonths(`${k.slice(0, 7)}-01`, shift + 1).slice(0, 7)}-10`;
  }
  return out;
}

/** A regencia whose period ends far from every semester (more than 3 months): the initial report right after the
 *  opening («Abril 2025», «Febrero - Abril 2024») or an extra one. It never counts as a semester's regencia. */
export const isExtraReport = (b: Project, period: string | undefined) => !!periodEnd(period) && !regenciaKeyForPeriod(b, period);

const IMG = /\.(jpe?g|png|gif|webp|heic|heif)$/i;
/** Where a file from SETENA goes, by the month of its entry (no guessing):
 *  photos → that month's Fotos · documents (PDF / Word) → that month's Regencias, or its «Notas de recibido» when
 *  `receipt` (a later document of the same day: SETENA's receipt of the regencia posted just before).
 *  While the project has no opening date: the month's SETENA folder. */
export function setenaTarget(b: Project, ym: string, name: string, receipt = false): string {
  if (b.noOpeningDate) return monthFolderOf(b, ym, 'SETENA');
  return monthFolderOf(b, ym, IMG.test(name) ? 'Fotos' : receipt ? 'Notas de recibido' : 'Regencias');
}
export const isImage = (name: string) => IMG.test(name);

/** Folder of one month of a project (by date), e.g. «…/2026/11 - Noviembre/Documentos». */
export const monthFolderOf = (b: Pick<Project, 'code' | 'name'>, ym: string, sub: 'Fotos' | 'Regencias' | 'Notas de recibido' | 'Documentos' | 'SETENA' | 'Comunicados SETENA' | 'Cartas' | 'Garantía ambiental' | 'Regencias en otra bitácora') => `${projectFolder(b)}/${monthFolder(ym)}/${sub}`;

const monthFolder = (ym: string) => {
  const [y, m] = ym.split('-');
  return `${y}/${m} - ${MONTHS[Number(m) - 1]}`;
};

/** Folder of a delivery's files, in the month of its (possibly moved) date:
 *  'm:YYYY-MM' → <month of the inspection>/Fotos · 'r:YYYY-MM-DD' → <month of the Regencia>/Regencias · 's:start' → Inicio de obras. */
export function deliveryFolder(b: Project, key: string): string {
  if (key.startsWith('m:')) return `${projectFolder(b)}/${monthFolder(inspectionDate(b, key.slice(2)).slice(0, 7))}/Fotos`;
  if (key.startsWith('r:')) return `${projectFolder(b)}/${monthFolder(regenciaAnchor(b, key.slice(2)).slice(0, 7))}/Regencias`;
  return `${projectFolder(b)}/Inicio de obras`;
}

/** Folder of a Regencia's «nota de recibido» (the document SETENA sends back), next to its Regencias folder. */
export const receiptFolder = (b: Project, key: string) => deliveryFolder(b, key).replace(/\/Regencias$/, '/Notas de recibido');

/** Folder part of a saved path ('a/b/c.jpg' → 'a/b'). */
export const folderOf = (path: string) => path.split('/').slice(0, -1).join('/');
