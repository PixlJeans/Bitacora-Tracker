# 🌿 Bitácora Tracker

Desktop app (Windows and macOS) to track **SETENA environmental logbooks (bitácoras)** in Costa Rica.
It imports the SETENA PDF, works out every due date, and sends **native system notifications** even
when the window is closed to the tray. The app's screens are in Spanish; the code is in English.

**Stack:** Tauri 2 (Rust) + React 19 + TypeScript + Vite. No server: data lives in a local file.

---

## What it does

| | |
|---|---|
| **Projects** | Each project = code `D1-XXXX-YYYY` **+** project name, **opening date**, status (*Nueva*, *Abierta*, *Solicitud de Cierre*, *Terminada*), progress label, **location** and notes. |
| **Deliveries** | From the opening date, each adjustable: monthly 🚗 **Inspección** (photos) and 📋 **Llenado de bitácora** (a SETENA entry), and every 6 months the **Regencia** (due by the 10th of the month after its 6-month period ends; the next period starts the month after the last regencia's period, or after the opening; a report covering several semesters counts for each): ✍️ Elaboración → 🖊️ Firma del cliente → 📤 Subir → 🧾 Nota de recibido. Pending = this month only: a monthly inspección / bitácora not done in its month is replaced by the next month's (it stays in the history as «no se hizo»); a regencia is pending until the next one is due. Detected from the files downloaded from SETENA (photos, entries, regencia PDFs with their period and the client's digital signature). Every project with an opening date keeps its history, also «Solicitud de Cierre». |
| **🧭 Salidas** | Field-trip planner: day, time, who goes, meeting point, projects to visit (suggested: pending inspecciones, closest first), shortest route on Google Maps, «qué llevar» checklist, notes per stop, WhatsApp text. «Terminar salida» marks the visited projects' inspección and saves the notes into each project. |
| **Priority by date** | The list is sorted by the most urgent pending delivery (overdue first). |
| **Agenda y rutas** tab | Everything pending by date, and **trips** that group projects less than X km apart (configurable), with the route in Google Maps. |
| **Photos** | Date and GPS are read from the photos (EXIF): they set the visit date, tick the month's visit + photos, fill in the project location, and warn if the photos were taken far from the project. |
| **Photos from the phone** | «Fotos desde el celular» shows a QR. With the phone on the same Wi‑Fi, a page opens to pick the project, take or choose photos and write a note; they arrive in the app as a new entry (with date and GPS). |
| **Project log** | Entries with date, type, text and **photos / PDFs**, saved in `Documents/Bitácora Tracker/proyectos/<code>/`. Each one stays «Por subir a SETENA» until marked as uploaded. |
| **Closing projects** | Finished projects are archived with 📦: they leave the list and the reminders, keep all their history, and can be restored. |
| **Tabs** | **Tareas** (with «🌐 En SETENA»: latest entries and projects without entries for a month) · **Proyectos** · **Rutas** · **Archivadas**. Each project: Entregas · 🕘 Línea de tiempo · Notas · Ubicación. Light mode = SETENA look, dark mode = neon. |
| **Search** | Code (with or without dashes or zeros), project, status, progress and notes, ignoring case and accents; also searches archived projects. |
| **Notifications** | Native on Windows / macOS. Closing the window leaves it in the **tray**; reminders keep arriving. Starts with the system (hidden). |
| **PDF import** | In 3 steps: file → summary → **one by one**. Each project is saved when confirmed. Can be **paused** and resumed another day. |
| **Updates** | Built and installed on the laptop with `update-app.bat` (see below). |
| **Help** | **?** button bottom right: step-by-step tour or «¿Qué hace cada cosa?» mode. |
| **Export** | CSV for Excel (UTF‑8, `;` or `,` separator) and `.json` backup/restore. **Undo** with `Ctrl+Z`. |

Shortcuts: `N` new · `I` import · `R` summary · `1`–`6` tabs · `/` or `Ctrl+F` search · `,` settings · `Ctrl+Z` undo.

---

## Updating the app (on the laptop)

The app is built and installed on this laptop; GitHub only keeps a backup of the code.

1. **Once:** double-click **`install-tools.bat`** (installs Rust and the Visual Studio C++ build tools), then close the window.
2. **After every change:** double-click **`update-app.bat`**. It runs the tests, bumps the version, builds the app
   (5–10 min the first time, then 1–3 min), closes the old version, installs the new one silently, opens it, and
   backs up the code to GitHub. Your data in Documents › Bitácora Tracker is never touched.
3. **`backup-github.bat`** saves a backup to GitHub without rebuilding. **`run-dev.bat`** opens the app in development
   mode, where changes show up as soon as a file is saved.

## Building the installers by hand

- **GitHub Actions (optional, Windows + macOS):** **Actions → Installers → Run workflow** builds both installers in the
  cloud as a draft Release (useful for the Mac `.dmg`).
- **Windows PC:** needs [Node.js LTS](https://nodejs.org), [Rust](https://rustup.rs) and *Visual Studio Build Tools*
  with "Desktop development with C++". Double-click **`build-windows.bat`**; the `.exe` ends up in
  `src-tauri\target\release\bundle\nsis\`. **`run-dev.bat`** opens the app in development mode (reloads on save).
- **Mac:** double-click **`build-mac.command`** (needs Node.js, Rust and Xcode Command Line Tools).

> **macOS without an Apple signature:** the `.dmg` is ad‑hoc signed. The first time: right-click the app → **Open** → Open.
> If it says it's "damaged": `xattr -cr "/Applications/Bitacora Tracker.app"`.
>
> **Windows:** SmartScreen may say "Windows protected your PC" because there's no signing certificate → *More info* → *Run anyway*.

---

## Where the data lives

In a normal, visible folder, **Documents › Bitácora Tracker** (Windows and macOS):
- `bitacoras.json` — all your data (with a `bitacoras.bak.json` copy)
- `respaldos/` — one automatic backup per day (the 20 most recent are kept) and one before each factory reset
- `proyectos/<code>/` — photos and files of each project

These on-disk names are kept from earlier versions. Files saved by v1.5 and earlier (Spanish keys) are read and
converted automatically (`normalize()` in `src/lib/store.ts`); they are saved in the new format on the next change.

In **Settings → Tus datos** you can open the folder, **change** it (e.g. to OneDrive or iCloud) and **move the data to
another computer** (export / import the `.json`, or copy the folder and choose *Cambiar carpeta…* → «Usar esos datos»).

## Web version (optional)

The same app also runs in a browser with sign-in (`npm run build:web` → `dist-web/`, plus the single-file PHP server
`web/api.php`, PHP 7.4+, no database). The desktop app doesn't need it.

## Structure
```
src/
  lib/types.ts       data model
  lib/store.ts       single store, loading/migrating saved data, saving, undo, reminder scheduling
  lib/schedule.ts    monthly / semiannual rules, priority by date, agenda (all dates are computed here)
  lib/exif.ts        date and GPS from photos (JPEG EXIF, no dependencies)
  lib/geo.ts         distances, reading coordinates / Maps links, groups of nearby projects and routes
  lib/parser.ts      extracting code + project + status from the PDF text
  lib/pdf.ts         reading the PDF row by row (pdf.js)
  lib/search.ts      search
  lib/csv.ts         CSV export
  lib/backend.ts     bridge to Tauri (or localStorage / PHP server in the browser)
  ui/…               project list, editor, calendar, deliveries, log, agenda, import, review, settings, help
src-tauri/src/lib.rs    local file, notification thread, tray, autostart
src-tauri/src/phone.rs  photos from the phone over Wi‑Fi (with phone.html)
test/                PDF reader, schedule rules, search and deliveries tests (npm test)
```

## Tuning the PDF reader
If a SETENA PDF isn't read well, copy a few lines of its text and add them as a case in `test/parser.test.ts`;
the logic is in `src/lib/parser.ts` (it handles tables, «code → name», section headings like «SOLICITUD DE CIERRE»
and names split over two lines). Scanned PDFs (image only) have no text: copy and paste instead.
