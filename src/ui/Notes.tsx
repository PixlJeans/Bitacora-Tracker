// ===== 📝 Notas: one notepad for anything not tied to a project (saved at once, in your data) =====
import { useAppData, setGeneralNotes } from '../lib/store';
import { openModal, closeModal } from './core';
import { NoteBox } from './Delivery';

export function openNotes() {
  openModal(<GeneralNotes />, 'notes-modal');
}

function GeneralNotes() {
  const d = useAppData();
  return (
    <div className="general-notes">
      <h2>📝 Notas</h2>
      <p className="muted sm">Para lo que no es de un proyecto: llamadas, pendientes, ideas. Se guarda solo. (Las notas de cada proyecto están en su pestaña 📝 Notas.)</p>
      <NoteBox value={d.notes ?? ''} rows={12} className="general" placeholder="Escribe aquí…" onSave={setGeneralNotes} />
      <div className="modal-btns"><button type="button" className="modal-btn ok" onClick={closeModal}>Listo</button></div>
    </div>
  );
}
