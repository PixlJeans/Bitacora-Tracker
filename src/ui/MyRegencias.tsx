// ===== 📥 «Agregar mis regencias»: pick the regencia PDFs you have; each one is read for its period =====
import { useRef, useState } from 'react';
import type { Project } from '../lib/types';
import { mutate } from '../lib/store';
import { classifyDoc, type DocInfo } from '../lib/docKind';
import { docReader } from '../lib/docSort';
import { projectFolder } from '../lib/folders';
import { addMyDocsIn, type MyDocResult } from '../lib/myRegencias';
import { todayISO } from '../lib/dates';
import { expectedPeriod } from '../lib/projectDates';
import { regenciaDue } from '../lib/schedule';
import { backend } from '../lib/backend';
import { alertBox, toast } from './core';
import { saveAttachments } from './ProjectLog';


export function MyRegenciasButton({ b }: { b: Project }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  async function add(files: File[]) {
    const pdfs = files.filter(f => /\.pdf$/i.test(f.name));
    if (!pdfs.length) { toast('Elige archivos PDF de regencias'); return; }
    const items: { name: string; path: string; info: DocInfo }[] = [];
    try {
      // saved in the project's «Mis regencias» folder (not a month folder: there it would look like an upload to SETENA)
      const atts = await saveAttachments(b.code, pdfs, todayISO(), i => setBusy(`Guardando ${i} de ${pdfs.length}…`), `${projectFolder(b)}/Mis regencias`);
      for (const [i, a] of atts.entries()) {
        setBusy(`Leyendo ${i + 1} de ${atts.length}…`);
        let info: DocInfo = { kind: 'notext' };
        try {
          info = classifyDoc(await docReader.text(a.path), b.code);
          if (info.kind === 'notext') { const o = await docReader.ocr(a.path); if (o && !o.photo) info = classifyDoc(o.text, b.code); }
        } catch { /* unreadable: reported below */ }
        items.push({ name: a.name, path: a.path, info });
      }
    } catch (e) { toast('No se pudo guardar: ' + String(e)); setBusy(''); return; }
    setBusy('');
    let res: MyDocResult[] = [];
    mutate(d => { res = addMyDocsIn(d, b.id, items, todayISO()); });
    // the files that were not regencias don't stay in the folder
    for (const it of items) if (!res.find(r => r.name === it.name)?.keys.length && !['regencia', 'receipt'].includes(it.info.kind)) backend.deleteAttachment(it.path).catch(() => { /* */ });
    alertBox('📥 Regencias leídas', (
      <div className="myreg-sum">
        <table className="pd-table"><thead><tr><th>Archivo</th><th>Periodo</th><th>Semestres</th></tr></thead>
          <tbody>{res.map(r => (
            <tr key={r.name}><td><b>{r.ira ?? (r.kind === 'receipt' ? 'Nota de recibido' : '—')}</b><br /><small className="muted">{r.name}</small></td>
              <td>{r.period ?? <span className="muted">—</span>}</td>
              <td>{r.keys.length ? r.keys.map(k => <div key={k}>{expectedPeriod(regenciaDue(b, k.slice(2)))}</div>) : <small className="muted">{r.note}</small>}</td></tr>))}</tbody>
        </table>
        <p className="muted sm">Cada archivo cuenta para los semestres de su periodo, no por la fecha en que se agregó. Quedan marcadas la elaboración y la firma del cliente (si el PDF la tiene). «Subida» se marca cuando la regencia esté en la bitácora de SETENA y descargues de SETENA.</p>
      </div>
    ), '📥');
  }
  return (
    <span className="myreg-btn">
      <button type="button" className="btn sm" disabled={!!busy} onClick={() => ref.current?.click()} title="Elige los PDF de regencias que tienes (también varios a la vez). Se lee el periodo de cada uno para saber qué semestres cubre.">📥 Agregar mis regencias (PDF)</button>
      {busy && <small className="muted"> {busy}</small>}
      <input ref={ref} type="file" accept=".pdf,application/pdf" multiple hidden onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) void add(f); }} />
    </span>
  );
}
