# StudyOS

A responsive, local-first study workspace for CBSE Class 12 and JEE preparation. StudyOS includes independent CBSE Boards, JEE Main and JEE Advanced trackers and editable per-exam portions; chapter notes and embedded YouTube links; study-time logging and configurable focus/break timers; six-stage spaced revisions with retained cycle history; recall cards; practice-test and mistake logs; analytics; a chapter-level PYQ/book PDF library with completion checklists; dashboard reminders, a daily quote, live clock, and water check-ins; and JSON backup/restore.

## Run locally

**Requirements:** Node.js 18 or newer and npm.

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). No environment variables, account, API key, or backend are required.

## Commands

| Command | Purpose |
| --- | --- |
| `npm start` | Start the Vite development server |
| `npm run build` | Create the production app in `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the Vitest suite |

Build and test in CI using Node.js 22 and `npm ci`; the existing GitHub Actions workflows remain unchanged.

## Study data and privacy

- Study records use browser `localStorage` under the `jee-cbse-study-os-v1` key. Exam completion, question counts, revisions, sessions, test results, and mistakes are kept separate by exam.
- Study records remain in this browser when the site is closed and reopened. Configurable focus and break timers save their deadline/paused time locally, resume with the correct remaining time, and display the minutes left; a completed timer does not create a study-session record automatically. An optional 20-20-20 eye-break prompt is part of focus sessions.
- The overview greets K.B.Nithish and plays a brief boot-up animation when the browser tab becomes visible again or when returning to Overview. The animation respects the system reduced-motion preference.
- PDF books/questions and `.txt`, `.md`, or `.markdown` notes are stored as blobs in IndexedDB (`study-os-vault`) and remain on the device. StudyOS applies no per-file size limit; actual storage is still constrained by browser quota and available device space. Existing files are imported only after you select them in the file picker—web browsers do not let the app scan your computer automatically. The library supports drag-and-drop, renaming, chapter attachment, PDF reading, and plain-text/Markdown reading. PDFs are not included in JSON backups; keep a separate copy of imported files.
- Imported PDFs and note files can be categorized as PYQs, book/notes, or other, attached to a topic, and opened in the browser reader to work through. Topic and subject completion, reminders, water check-ins, and timer preferences are included in JSON backups. Reminders remain visible when you return; optional browser notifications fire only while the site is open, not when it has been closed.
- Starter notes and recall cards are explicitly labeled as examples, not official or exhaustive syllabus content. Chapter notes save Markdown/LaTeX source as text; they are not rendered as rich preview.
- YouTube links open in an embedded player when YouTube permits it, with a saved start timestamp. Playback availability, restrictions, and controls remain subject to YouTube.
- Book discovery links open the original ReadYourFlow Class 12 catalogue and official NCERT textbook selectors. StudyOS does not scrape, embed, or re-host those external catalogue pages or book files.
- **Settings → Download backup** exports the current study records as JSON. **Restore backup** replaces current records after confirmation. Keep backups private because they contain personal study notes.
- Clearing site data, using a different browser/profile/device, or private browsing can remove or isolate local records. The app does not sync data.
- In production, the service worker caches the app shell and same-origin assets after they have been visited. User data is stored locally independently of the cache. Development mode does not register the service worker.

## Curriculum accuracy and versioning

The chapter list is an **editable planning checklist**, not a complete or verified representation of any current official syllabus. It contains broad Class 11/12 PCM topics, an IP unit outline, and a CBSE English Core checklist; individual topics may be included, deleted, renamed, or structured differently by exam and academic year. Do not infer topic weightages from it.

Open **Settings → Official curriculum references** to reach the official CBSE 2026–27 curriculum, the CBSE Physics subject curriculum, the NCERT Class XII textbook selector, and the published JEE Main and JEE Advanced 2026 references. These JEE links are specifically for 2026 and are **not represented as 2027 syllabus confirmation**. Check NTA and JEE Advanced notices for the target exam year when they are published, and reconcile your personal checklist with the applicable official documents.

## Implementation notes

- React 19 and Vite provide the single-page application.
- Tailwind CSS is available in the existing project setup; the StudyOS interface uses a small set of custom responsive styles.
- `src/data/studyData.js` holds the editable subject/chapter planning data and source links.
- `src/common/utils/fileVault.js` contains the small IndexedDB file-vault adapter.
- `src/App.jsx` contains local state management and the study workflows; unrelated task-dashboard components and repository workflows are retained.
- No copyrighted textbooks or notes are bundled, scraped, or re-hosted. Users add their own links and files.

## Deployment

Run `npm run build` and serve the generated `dist/` directory over HTTPS (required for service workers outside localhost). The existing GitHub Pages deployment workflow is preserved. Ensure the configured Vite base path matches the Pages URL when deploying under a repository subpath.
