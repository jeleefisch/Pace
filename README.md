# Pace

Pace is a personal, local-first payroll and budgeting tracker. It keeps payroll and financial records in browser/device storage, with no account, hosted backend, or cloud sync required.

## Main features

- Dashboard with monthly earnings, unpaid shifts, payday status, and quick shift actions.
- Weekly cut-off earnings grouped Monday through Sunday; the Payday Summary shows only
  weeks with shifts from the current calendar month and totals only those month's shifts.
- Work Log with saved shift payroll, filters, paid/unpaid controls, and CSV export.
- Pay periods, actual payment records, and payroll-rate history.
- Pondo transaction ledger, savings goals, and financial insights.
- Backup export/import, automatic safety snapshots, and CSV exports.
- Installable PWA support with an offline app shell in supported browsers.

## Technology

Next.js 16 (App Router, static export), React 19, JavaScript, and Tailwind CSS 4. The application data is stored locally using browser storage; the service worker caches the static application shell and assets, not financial records.

## Run locally

Requirements: Node.js and npm compatible with the lockfile.

```bash
npm ci
npm run dev
```

Open <http://localhost:3000>. Useful checks:

```bash
npm test
npm run lint
npm run build
```

`npm run build` creates the static site in `out/` because `next.config.mjs` uses `output: "export"`. `npm start` is not the production preview path for this static export. To preview the generated site, serve `out/` with a static HTTP server. Service workers require a secure context (HTTPS, or localhost for local development); PWA behavior is enabled only in production builds.

## Install Pace

Open the deployed static site over HTTPS in a supported browser. Use the in-app Install option when the browser offers it. On iPhone/iPad, open Pace in Safari, choose Share, then **Add to Home Screen**. Browser support and install prompts vary; installation and offline reopening should be manually checked on the target devices. An installed app can continue to use its local data offline after the shell has been cached, subject to browser storage policies.

## Backups and restore

Pace stores records on the current browser/device. Use the in-app backup export regularly and keep the resulting file somewhere separate from the device. Use the in-app import/restore flow to restore a backup; importing and resetting create a safety snapshot first, and a failed snapshot should block the destructive action. A backup on one browser/device is not automatically available on another. CSV exports are useful for external recordkeeping but are not full Pace backups.

Avoid clearing site data or uninstalling the app before exporting a backup. Browser storage can be cleared by the user, browser settings, or operating-system storage management.

