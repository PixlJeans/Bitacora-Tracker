// ===== Bitácora Tracker data model =====
// A project (bitácora) ALWAYS has its code + project name together (they never exist apart).
// Deliveries are AUTOMATIC from the opening date: the user only changes the status.

import type { DocInfo } from './docKind';

export type Status = 'open' | 'new' | 'closing' | 'resigning' | 'resigned' | 'finished';

export const STATUSES: { id: Status; name: string; short: string }[] = [
  { id: 'new', name: 'Nueva', short: 'Nueva' },
  { id: 'open', name: 'Abierta', short: 'Abierta' },
  { id: 'closing', name: 'Solicitud de Cierre', short: 'Sol. cierre' },
  { id: 'resigning', name: 'Solicitud de Renuncia', short: 'Sol. renuncia' },
  { id: 'resigned', name: 'Renuncia', short: 'Renuncia' },
  { id: 'finished', name: 'Terminada', short: 'Terminada' }
];
export const statusName = (e: Status) => STATUSES.find(x => x.id === e)?.name ?? e;

/** New and Open: monthly Informe Regencial + Regencia every 6 months, always.
 *  Closing request (Solicitud de Cierre): no more monthly / semester deliveries, but it has its own closing steps
 *  (final regencia → SETENA approves → guarantee returned), see closure.ts. */
export const isActiveProject = (b: { status: Status; archived?: boolean }) => (b.status === 'new' || b.status === 'open') && !b.archived;
/** Solicitud de Renuncia: the regente presented his resignation, SETENA hasn't accepted it yet (no deliveries,
 *  but not finished: it becomes Renuncia when SETENA's page lists him «(Renuncia)»).
 *  No more deliveries and ready to archive: Solicitud de Cierre, Renuncia (the regente resigned) or Terminada. */
export const isFinished = (e: Status) => e === 'closing' || e === 'resigned' || e === 'finished';

/** A file saved in <data folder>/proyectos/<code>/ (path relative to the data folder). */
export interface Attachment {
  id: string;
  name: string;
  path: string;
  thumb: string | null;     // miniatura (fotos)
  type: 'photo' | 'pdf' | 'other';
  takenOn?: string | null;  // date the photo was taken (EXIF) YYYY-MM-DD
  lat?: number | null;     // photo GPS (EXIF)
  lng?: number | null;
  role?: 'receipt';         // the «nota de recibido» SETENA sends back for a Regencia
}

/** Project location (to group nearby visits on the same day). */
export interface ProjectLocation {
  lat: number;
  lng: number;
  text: string;           // optional address / landmark
  source: 'manual' | 'photo' | 'regencia';
}

// ===== Deliveries: each Informe Regencial (monthly) and each Regencia (every 6 months) =====
// Key: 'm:YYYY-MM' (monthly) or 'r:YYYY-MM-DD' (semiannual, automatic due date).
// Each step stores the DATE it was done (editable) or null if it is still missing.
export type Step = 'visit' | 'photos' | 'letter' | 'signed' | 'uploaded' | 'received';
// Monthly: INSPECCIÓN (site visit, `visit`) and BITÁCORA (presented to SETENA, `uploaded`).
// Regencia (every 6 months): one check, presented (`uploaded`). Photos and letter are supporting material.
export const STEPS: { id: Step; name: string; icon: string; main: boolean }[] = [
  { id: 'visit', name: 'Inspección', icon: '🚗', main: true },
  { id: 'photos', name: 'Fotos', icon: '📷', main: false },
  { id: 'letter', name: 'Carta', icon: '✉️', main: false },
  { id: 'signed', name: 'Firma del cliente', icon: '🖊️', main: false },
  { id: 'uploaded', name: 'Bitácora', icon: '📋', main: true },
  { id: 'received', name: 'Nota de recibido', icon: '🧾', main: false }
];
export interface Delivery {
  planned: string | null;  // inspection date moved by hand (null = automatic: the opening day)
  due: string | null;    // due date adjusted by hand (null = automatic)
  visit: string | null;
  photos: string | null;
  letter: string | null;    // date the letter was ready (Regencia: «Elaboración»)
  signed?: string | null;   // Regencia: date the client signed it (then it is sent to SETENA)
  uploaded: string | null;   // date it was uploaded to SETENA (= submitted)
  received: string | null; // Regencia: SETENA's «nota de recibido» (date)
  letterText: string;      // the letter for SETENA (a template will fill it later)
  notes?: string;          // notes of that month / Regencia
  files: Attachment[];     // photos and documents (letter, PDF) of this delivery, saved in proyectos/<code>/
}
export const emptyDelivery = (): Delivery => ({ planned: null, due: null, visit: null, photos: null, letter: null, signed: null, uploaded: null, received: null, letterText: '', files: [] });
export const MONTHLY_NAME = 'Bitácora';
export const SEMIANNUAL_NAME = 'Regencia';

/** A log entry of the project, like in the SETENA portal (Escribir / Adjunto). */
export type EntryType = 'visit' | 'regencia' | 'observation' | 'other';
export const ENTRY_TYPES: { id: EntryType; name: string; icon: string }[] = [
  { id: 'visit', name: 'Visita / inspección', icon: '📷' },
  { id: 'regencia', name: 'Regencia (semestral)', icon: '🗂️' },
  { id: 'observation', name: 'Observación', icon: '👁️' },
  { id: 'other', name: 'Otra anotación', icon: '📝' }
];
export interface LogEntry {
  id: string;
  date: string;            // YYYY-MM-DD
  type: EntryType;
  text: string;
  attachments: Attachment[];
  regencia: string | null;   // due date of the Regencia it covers (if the entry is a Regencia)
  uploaded: boolean;          // already uploaded to SETENA
  uploadedOn: string | null;
  source: 'pc' | 'phone';
  batch?: string;            // photos that arrived together from the phone
  createdOn: string;
}

/** Project progress: Pendiente (red) · En proceso (yellow) · Listo (green). Names and colors are editable. */
export interface Label {
  id: string;
  name: string;
  color: string; // #rrggbb
}

/** Summary of a project's page in the SETENA portal. */
/** One entry of a SETENA bitácora, exactly as the portal lists it. `files`: the names they were saved with. */
export interface SetenaEntry { id?: string | null; date: string; time?: number | null; author: string; text: string; files: string[] }

export interface SetenaInfo {
  avance: number | null;        // the progress % of the consultant's participation (slider on the page)
  lastEntry: string | null;     // date of the newest entry
  entries: number;              // how many entries
  people: string[];             // participants, «NOMBRE (Activo)» / «NOMBRE (Renuncia)»
  others: string[];             // other people who wrote entries (developer, another consultant…)
  participationClosed: boolean; // «Participación Cerrada»
  approvedOn: string | null;    // date SETENA approved the bitácora request (Solicitudes)
  readAt: string;               // when it was read
}

export interface Project {
  id: string;
  code: string;        // D1-0170-2020
  name: string;        // CONDOMINIO VISTA DEL BOSQUE
  status: Status;
  labelId: string;    // avance
  openedOn: string;      // YYYY-MM-DD: base of ALL deliveries (monthly on the same day; Regencia every 6 months)
  notes: string;
  uploads: string[];   // months with the Informe Regencial uploaded: 'YYYY-MM'
  visits: string[];// months with the visit done: 'YYYY-MM'
  regencias: string[];    // Regencias submitted: automatic due date 'YYYY-MM-DD'
  archived: boolean;
  archivedOn: string | null;
  entries: LogEntry[];
  location?: ProjectLocation | null;
  deliveries?: Record<string, Delivery>;
  lastUpdated: string | null;
  createdOn: string;        // YYYY-MM-DD (added to the app)
  noOpeningDate?: boolean;  // the opening date is unknown (not in the PDF): no deliveries until it is set
  setenaStart?: string;     // date of the first entry in the SETENA bitácora (the bottom of its page)
  setenaUrl?: string;       // its page in the SETENA portal
  setena?: SetenaInfo;      // what its SETENA page says (read with «Descargar todo de SETENA»)
  docs?: Record<string, DocInfo & { placed: boolean }>;
  /** Regencia PDFs added by hand («📥 Agregar mis regencias»), read for their period: not from SETENA. Key = file name. */
  myDocs?: Record<string, MyDoc>;
  setenaPhotos?: Record<string, number>;
  setenaLog?: SetenaEntry[]; // every entry of its SETENA bitácora, as SETENA has it (oldest first), from «Descargar de SETENA»
  closure?: Closure;       // closing the project (Solicitud de Cierre): steps checked by hand (null = unchecked by hand); see closure.ts
  shiftedDues?: string[];  // Regencia keys whose due date the app moved because the semesters were postponed (regenciaShift)
  resignChecked?: boolean; // its «renuncia» in SETENA was already turned into the Renuncia state once (not again if changed back) // photos downloaded from SETENA, by the date of their entry (read from the folders) // each SETENA PDF (by file name): what it is, read from it
}

/** Closing a project: final regencia steps, SETENA's approval, the guarantee returned to the owner. */
export type ClosureStep = 'letter' | 'signed' | 'uploaded' | 'received' | 'notice' | 'approved' | 'guarantee';
export type Closure = Partial<Record<ClosureStep, string | null>>;

/** A saved overall review. */
export interface Review {
  id: string;
  period: string;
  date: string;
  reviewed: string[];
  notes: string;
  summary: { open: number; new: number; closing: number; notUploaded: number };
}

export interface Snoozed {
  key: string;
  at: number;
  title: string;
  body: string;
  kind: ReminderKind;
  ref: string;
}

export interface Settings {
  reminderTime: string;         // 'HH:MM'
  notifications: boolean;
  autoStart: boolean;
  theme: 'dark' | 'light' | 'system';
  accent: string;
  textSize: number;
  csvSeparator: ';' | ',';
  tutorialSeen: boolean;
  radiusKm: number;           // distance to group nearby projects on the same day
  home: { lat: number; lng: number; text: string } | null;  // where the routes start (and end)
  roundTrip: boolean;         // the route goes back to the start point
  look?: number;              // visual style version (1 = SETENA style, v52)
  tripPeople?: string;        // 🧭 Salidas: who usually goes (remembered for the next trip)
  tripBring?: string[];       // 🧭 Salidas: the usual «qué llevar» list
}

/** A PDF row inside an import reviewed one by one. */
export interface ImportRow {
  code: string;
  name: string;
  status: Status;
  openedOn: string;
  labelId: string;
  doubts: string[];
  existingId: string | null;
  result: 'pending' | 'imported' | 'skipped';
  noDate?: boolean;   // the PDF did not have the opening date
}

/** Import in progress: stored in the data so it can be PAUSED and resumed another day. */
export interface ImportSession {
  file: string;
  startedOn: string;
  i: number;
  rows: ImportRow[];
}

/** One project to visit on a field trip (🧭 Salidas). */
export interface TripStop {
  id: string;
  projectId: string;
  done: boolean;       // visited
  notes: string;       // what was seen there: goes into that month's notes when the trip is finished
}
/** A field trip (🧭 Salidas): a day out to visit projects, e.g. with Papá. */
export interface Trip {
  id: string;
  date: string;        // YYYY-MM-DD
  time: string;        // 'HH:MM' meeting time ('' = not set)
  title: string;       // optional ('' = «Salida del <día>»)
  people: string;      // who goes (e.g. «Papá»)
  meet: string;        // where to meet / leave from
  stops: TripStop[];
  bring: { id: string; text: string; done: boolean }[];  // what to bring / check before leaving
  notes: string;       // notes of the whole trip
  finishedOn: string | null;  // «Terminar salida»: inspections and notes saved into the projects
  createdOn: string;
}

/** A regencia PDF added by hand: where it is saved and what it says. */
export interface MyDoc {
  path: string;
  kind: 'regencia' | 'receipt' | 'other';
  ira?: string;
  period?: string;
  clientSigned?: string;
  regenteSigned?: string;
  keys: string[];        // the semesters («r:…») its period covers
  addedOn: string;
}

export interface AppData {
  version: 4;
  notes?: string;      // general notes (📝 Notas on the home screen), not tied to a project
  trips?: Trip[];      // 🧭 Salidas: field trips
  importSession: ImportSession | null;
  projects: Project[];
  labels: Label[];
  reviews: Review[];
  snoozed: Snoozed[];
  settings: Settings;
}

export type ReminderKind = 'monthly' | 'regencia' | 'semiannual' | 'group' | 'test' | 'visit' | 'weekly';

/** What the native process (Rust) fires as a system notification. */
export interface Reminder {
  key: string;
  at: number;
  until: number;
  title: string;
  body: string;
  kind: ReminderKind;
  ref: string;
}

export const DEFAULT_LABELS: Label[] = [
  { id: 'pending', name: 'Pendiente', color: '#ef4444' },
  { id: 'inProgress', name: 'En proceso', color: '#facc15' },
  { id: 'done', name: 'Listo', color: '#4ade80' }
];
