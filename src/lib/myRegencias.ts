// ===== 📥 «Agregar mis regencias»: regencia PDFs added by hand, read for their period =====
// Each file says which months it covers («Periodo Mayo 2022 - Octubre 2023»). That decides its semester(s), not the
// day it was added: one long report can cover several semesters. A file added here marks Elaboración (and the
// client's signature, when the PDF has it) for each semester it covers — never «Subida»: only SETENA can say that.
import type { AppData, MyDoc } from './types';
import type { DocInfo } from './docKind';
import { regenciaKeysForPeriod, isExtraReport } from './folders';
import { applyStep, deliveryOf } from './store';

export interface MyDocResult { name: string; kind: DocInfo['kind']; ira?: string; period?: string; keys: string[]; note: string }

/** Inside a mutate: records the files read (name → what classifyDoc found) in project `id`. */
export function addMyDocsIn(d: AppData, id: string, items: { name: string; path: string; info: DocInfo }[], today: string): MyDocResult[] {
  const b = d.projects.find(x => x.id === id);
  if (!b) return [];
  const out: MyDocResult[] = [];
  for (const { name, path, info } of items) {
    if (info.kind === 'foreign') { out.push({ name, kind: info.kind, ira: info.ira, period: info.period, keys: [], note: `⚠️ es de otro proyecto (${info.expediente ?? '¿?'}): no se agregó` }); continue; }
    if (info.kind !== 'regencia' && info.kind !== 'receipt') { out.push({ name, kind: info.kind, keys: [], note: info.kind === 'notext' ? 'sin texto (escaneado): no se pudo leer el periodo' : 'no parece una regencia' }); continue; }
    const keys = info.final ? [] : regenciaKeysForPeriod(b, info.period);
    const doc: MyDoc = JSON.parse(JSON.stringify({ path, kind: info.kind, ira: info.ira, period: info.period, clientSigned: info.clientSigned, regenteSigned: info.regenteSigned, keys, addedOn: today }));
    b.myDocs = { ...(b.myDocs ?? {}), [name]: doc };
    if (info.kind === 'regencia') {
      for (const k of keys) {
        const made = info.regenteSigned ?? info.clientSigned ?? null;
        if (!deliveryOf(b, k).letter && made) applyStep(b, k, 'letter', made);
        if (info.clientSigned && !deliveryOf(b, k).signed) applyStep(b, k, 'signed', info.clientSigned);
      }
    }
    const what = info.final ? 'informe final' : !info.period ? 'sin periodo legible' : isExtraReport(b, info.period) ? 'fuera de los semestres (p. ej. el inicial)' : `${keys.length} semestre(s)`;
    out.push({ name, kind: info.kind, ira: info.ira, period: info.period, keys, note: what });
  }
  return out;
}
